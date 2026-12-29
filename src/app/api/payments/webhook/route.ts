import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/db";
import { Payment } from "@/models/Payment";
import { razorpayChargeFields, verifyWebhookSignature } from "@/lib/payments/razorpay";
import { afterOnlineInvoicePayment, markInvoicePaid } from "@/lib/fees";
import { recordActivity } from "@/lib/activity";
import { handlePaymentLinkClosed, handlePaymentLinkPaid } from "@/lib/payments/paymentLinkWebhook";
import { SalesPaymentLink } from "@/models/SalesPaymentLink";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("x-razorpay-signature") || "";
  if (!verifyWebhookSignature(body, sig)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  const event = JSON.parse(body);
  await dbConnect();

  if (event.event === "payment.captured") {
    const payment = event.payload.payment.entity;
    const pay = await Payment.findOneAndUpdate(
      { razorpayOrderId: payment.order_id },
      { razorpayPaymentId: payment.id, status: "paid", paidAt: new Date(), ...razorpayChargeFields(payment) },
      { new: true }
    );
    // A payment link's payment may already be recorded by payment_link.paid,
    // which can land before or after this event.
    const charges = razorpayChargeFields(payment);
    if (payment.id && charges.razorpayFee !== undefined) {
      await Promise.all([
        Payment.updateMany({ razorpayPaymentId: payment.id, razorpayFee: { $exists: false } }, { $set: charges }),
        SalesPaymentLink.updateMany({ razorpayPaymentId: payment.id, razorpayFee: { $exists: false } }, { $set: charges }),
      ]);
    }
    if (pay?.purpose === "invoice" && pay.refId) {
      await markInvoicePaid(pay.refId.toString(), pay._id.toString(), { source: "razorpay_webhook" });
      await afterOnlineInvoicePayment(pay.refId.toString());
    }
    if (pay) {
      await recordActivity({
        targetUser: pay.user?.toString?.() || String(pay.user || ""),
        type: "payment.webhook_captured",
        label: `Razorpay webhook captured payment for ${pay.purpose}`,
        entityType: "Payment",
        entityId: pay._id.toString(),
        metadata: {
          purpose: pay.purpose,
          refId: pay.refId?.toString?.() || "",
          amount: pay.amount,
          razorpayOrderId: payment.order_id,
          razorpayPaymentId: payment.id,
          source: "razorpay_webhook",
        },
      });
    }
  } else if (event.event === "payment_link.paid") {
    await handlePaymentLinkPaid(event.payload?.payment_link?.entity || {}, event.payload?.payment?.entity || {});
  } else if (event.event === "payment_link.cancelled" || event.event === "payment_link.expired") {
    await handlePaymentLinkClosed(event.payload?.payment_link?.entity || {}, event.event === "payment_link.expired" ? "expired" : "cancelled");
  } else if (event.event === "payment.failed") {
    const payment = event.payload.payment.entity;
    // A parent can fail once and then pay on the same order, and Razorpay may
    // deliver the failure last: it must not undo a payment that went through.
    const pay = await Payment.findOneAndUpdate(
      { razorpayOrderId: payment.order_id, status: { $nin: ["paid", "refunded"] } },
      { status: "failed" },
      { new: true }
    );
    if (pay) {
      await recordActivity({
        targetUser: pay.user?.toString?.() || String(pay.user || ""),
        type: "payment.webhook_failed",
        label: `Razorpay webhook marked payment failed for ${pay.purpose}`,
        entityType: "Payment",
        entityId: pay._id.toString(),
        metadata: { purpose: pay.purpose, refId: pay.refId?.toString?.() || "", amount: pay.amount, razorpayOrderId: payment.order_id, source: "razorpay_webhook" },
      });
    }
  }
  return NextResponse.json({ received: true });
}
