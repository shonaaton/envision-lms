"use client";

import { useSearchParams } from "next/navigation";
import type { ChangeEvent, KeyboardEvent, UIEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, Check, CheckCheck, Crown, Download, ExternalLink, EyeOff, FileText, Image as ImageIcon, Inbox, Link2, MessageSquare, MessagesSquare, Paperclip, PenSquare, Search, Send, Shield, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ASK_COACH_READ_EVENT } from "@/components/ask-coach/events";
import {
  ASK_COACH_ACCEPT,
  ASK_COACH_MAX_LINKS,
  attachmentSummary,
  fileListProblem,
  fileRuleFor,
  formatFileSize,
  linkifySegments,
  normalizeLinkUrl,
} from "@/lib/askCoachAttachmentRules";

type Role = "student" | "instructor" | "admin";
type DeliveryStatus = "sent" | "delivered" | "seen";
type UserRef = { _id?: string; name?: string; username?: string; role?: Role } | null;
type ConversationRecord = {
  _id: string;
  type?: "direct" | "batch";
  title?: string;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  unreadCount?: number;
  currentStatus?: string;
  coach?: UserRef;
  student?: UserRef;
  participants?: UserRef[];
  batch?: { name?: string } | null;
};
type AttachmentRecord = {
  _id: string;
  kind: "image" | "document" | "link";
  name?: string;
  label?: string;
  url?: string;
  href?: string;
  mimeType?: string;
  size?: number;
};
type DraftLink = { url: string; label: string };
type ReadReceipt = { user?: string | { _id?: string }; readAt?: string };
type MessageRecord = {
  _id: string;
  conversation?: string | { _id?: string };
  sender?: UserRef;
  body?: string;
  attachments?: AttachmentRecord[];
  createdAt?: string;
  flagged?: boolean;
  moderationStatus?: string;
  status?: string;
  deliveryStatus?: DeliveryStatus;
  readBy?: ReadReceipt[];
  readByCount?: number;
  recipientCount?: number;
  flagReasons?: string[];
};
type TargetRecord = { _id: string; name?: string };
type AskCoachResponse = {
  conversations: ConversationRecord[];
  messages: MessageRecord[];
  targets: {
    students?: TargetRecord[];
    coaches?: TargetRecord[];
    batches?: TargetRecord[];
  };
  currentUser?: { id: string; role: Role };
};

const nearBottomDistance = 120;
const groupGapMs = 5 * 60 * 1000;

function roleLabel(role?: Role) {
  if (role === "instructor") return "Coach";
  if (role === "admin") return "Academy";
  if (role === "student") return "Student";
  return "";
}

function initials(name?: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return ((parts[0][0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] || "" : "")).toUpperCase();
}

const avatarTones = [
  "bg-violet-100 text-violet-700",
  "bg-sky-100 text-sky-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-700",
  "bg-teal-100 text-teal-700",
  "bg-indigo-100 text-indigo-700",
  "bg-orange-100 text-orange-700",
];

function avatarTone(seed?: string) {
  let hash = 0;
  for (const char of seed || "") hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return avatarTones[hash % avatarTones.length];
}

function Avatar({ name, size = "md", className }: { name?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-bold ring-2 ring-white",
        size === "sm" ? "h-7 w-7 text-[10px]" : size === "lg" ? "h-11 w-11 text-sm" : "h-10 w-10 text-xs",
        avatarTone(name),
        className
      )}
    >
      {initials(name)}
    </span>
  );
}

function RoleChip({ role }: { role?: Role }) {
  const label = roleLabel(role);
  if (!label) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-1.5 py-px text-[10px] font-bold uppercase tracking-wide",
        role === "instructor" ? "bg-brand-50 text-brand-500" : role === "admin" ? "bg-accent-100 text-accent-600" : "bg-slate-100 text-slate-600"
      )}
    >
      {label}
    </span>
  );
}

function idOf(value: unknown) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    const candidate = value as { _id?: string; toString?: () => string };
    return candidate._id || candidate.toString?.() || "";
  }
  return "";
}

function conversationIdOf(message: MessageRecord) {
  return typeof message.conversation === "string" ? message.conversation : message.conversation?._id || "";
}

function senderIdOf(message: MessageRecord) {
  return idOf(message.sender);
}

function readReceiptUserId(receipt: ReadReceipt) {
  return idOf(receipt.user);
}

function hasReadMessage(message: MessageRecord, userId: string) {
  return Boolean(userId && (message.readBy || []).some((receipt) => readReceiptUserId(receipt) === userId));
}

function validDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isSameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function dayLabel(value?: string) {
  const date = validDate(value);
  if (!date) return "";
  const today = startOfLocalDay(new Date());
  const messageDay = startOfLocalDay(date);
  const dayDiff = Math.round((today.getTime() - messageDay.getTime()) / 86400000);
  if (dayDiff === 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  if (dayDiff > 1 && dayDiff < 7) return new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(date);
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function messageTime(value?: string) {
  const date = validDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

function conversationTime(value?: string) {
  const date = validDate(value);
  if (!date) return "";
  const now = new Date();
  if (isSameLocalDay(date, now)) return messageTime(value);
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(date);
}

function statusLabel(status?: DeliveryStatus) {
  if (status === "seen") return "Seen";
  if (status === "delivered") return "Delivered";
  return "Sent";
}

function MessageBody({ text, mine }: { text: string; mine: boolean }) {
  return (
    <>
      {linkifySegments(text).map((segment, index) =>
        segment.type === "link" ? (
          <a
            key={index}
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={cn("break-all font-semibold underline underline-offset-2", mine ? "text-white" : "text-brand")}
          >
            {segment.text}
          </a>
        ) : (
          <span key={index} className="whitespace-pre-wrap">{segment.text}</span>
        )
      )}
    </>
  );
}

function linkHost(url?: string) {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

function MessageAttachments({ attachments, mine }: { attachments: AttachmentRecord[]; mine: boolean }) {
  const images = attachments.filter((item) => item.kind === "image" && item.href);
  const others = attachments.filter((item) => !(item.kind === "image" && item.href));
  return (
    <div className="mt-2 space-y-2">
      {images.length > 0 && (
        <div className={cn("grid gap-1.5", images.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
          {images.map((item) => (
            <a key={item._id} href={item.href} target="_blank" rel="noopener noreferrer" className={cn("block overflow-hidden rounded-md bg-slate-100 ring-1 ring-black/5", images.length === 1 && "w-fit max-w-full")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- access-checked API file, not an optimisable static image */}
              <img
                src={item.href}
                alt={item.name || "Image"}
                loading="lazy"
                className={images.length > 1 ? "h-36 w-full object-cover" : "block h-auto max-h-72 w-auto min-w-24 max-w-full object-contain"}
              />
            </a>
          ))}
        </div>
      )}
      {others.map((item) => {
        const isLink = item.kind === "link";
        const href = isLink ? item.url : item.href;
        if (!href) return null;
        return (
          <div
            key={item._id}
            className={cn(
              "flex min-w-0 items-center gap-2.5 rounded-md border px-2.5 py-2",
              mine ? "border-white/25 bg-white/10" : "border-slate-200 bg-slate-50"
            )}
          >
            <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md", mine ? "bg-white/15 text-white" : "bg-brand/10 text-brand")}>
              {isLink ? <Link2 size={17} /> : <FileText size={17} />}
            </span>
            <a href={href} target="_blank" rel={isLink ? "noopener noreferrer nofollow" : "noopener noreferrer"} className="min-w-0 flex-1">
              <span className={cn("block truncate text-sm font-bold", mine ? "text-white" : "text-slate-900")}>
                {isLink ? item.label || linkHost(item.url) || item.url : item.name}
              </span>
              <span className={cn("block truncate text-[11px]", mine ? "text-white/70" : "text-slate-500")}>
                {isLink ? item.url : `${(item.name?.split(".").pop() || "file").toUpperCase()} - ${formatFileSize(item.size || 0)}`}
              </span>
            </a>
            <a
              href={isLink ? href : `${href}?download=1`}
              target="_blank"
              rel={isLink ? "noopener noreferrer nofollow" : "noopener noreferrer"}
              aria-label={isLink ? "Open link" : `Download ${item.name}`}
              title={isLink ? "Open link" : "Download"}
              className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-md", mine ? "text-white/80 hover:bg-white/15" : "text-slate-500 hover:bg-slate-200")}
            >
              {isLink ? <ExternalLink size={15} /> : <Download size={15} />}
            </a>
          </div>
        );
      })}
    </div>
  );
}

function MessageStatus({ message }: { message: MessageRecord }) {
  const title = `${statusLabel(message.deliveryStatus)}${
    message.recipientCount ? ` - read by ${message.readByCount || 0} of ${message.recipientCount}` : ""
  }`;
  if (message.deliveryStatus === "seen") {
    return <CheckCheck size={15} className="text-sky-500" aria-label="Seen" />;
  }
  if (message.deliveryStatus === "delivered") {
    return <CheckCheck size={15} className="text-slate-500" aria-label="Delivered" />;
  }
  return <Check size={15} className="text-slate-500" aria-label={title} />;
}

export default function AskCoachClient({ role }: { role: Role }) {
  const searchParams = useSearchParams();
  const [data, setData] = useState<AskCoachResponse>({ conversations: [], messages: [], targets: {} });
  const [activeId, setActiveId] = useState("");
  const [mobilePanel, setMobilePanel] = useState<"conversations" | "chat" | "compose">("chat");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [links, setLinks] = useState<DraftLink[]>([]);
  const [linkFormOpen, setLinkFormOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [receiver, setReceiver] = useState("");
  const [batch, setBatch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const [listFilter, setListFilter] = useState<"all" | "unread" | "direct" | "batch">("all");

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const previousLastMessageRef = useRef("");
  const initialScrollConversationRef = useRef("");
  const readPendingRef = useRef<Set<string>>(new Set());

  const currentUserId = data.currentUser?.id || "";

  const load = useCallback(async (nextConversationId?: string) => {
    const params = new URLSearchParams();
    const requestedConversation = nextConversationId || activeId || searchParams?.get("conversation") || "";
    if (query) params.set("q", query);
    if (requestedConversation) params.set("conversation", requestedConversation);
    const res = await fetch(`/api/ask-coach${params.toString() ? `?${params.toString()}` : ""}`, { cache: "no-store" });
    if (!res.ok) return;
    const next: AskCoachResponse = await res.json();
    setData(next);

    const requestedFromUrl = searchParams?.get("conversation");
    if (requestedFromUrl && next.conversations.some((conversation) => conversation._id === requestedFromUrl)) {
      setActiveId(requestedFromUrl);
      return;
    }
    if (requestedConversation && next.conversations.some((conversation) => conversation._id === requestedConversation)) {
      setActiveId(requestedConversation);
      return;
    }
    if (!activeId && next.conversations[0]?._id) {
      setActiveId(next.conversations[0]._id);
      return;
    }
    if (activeId && !next.conversations.some((conversation) => conversation._id === activeId) && next.conversations[0]?._id) {
      setActiveId(next.conversations[0]._id);
    }
  }, [activeId, query, searchParams]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [load]);

  // Most recent activity first; a conversation opened from a link is prepended by the API, so re-sort here.
  const conversations = useMemo(
    () =>
      [...data.conversations].sort(
        (a, b) => (validDate(b.lastMessageAt)?.getTime() || 0) - (validDate(a.lastMessageAt)?.getTime() || 0)
      ),
    [data.conversations]
  );
  const activeConversation = conversations.find((conversation) => conversation._id === activeId) || conversations[0];
  const activeMessages = useMemo(
    () => data.messages.filter((item) => conversationIdOf(item) === activeConversation?._id),
    [data.messages, activeConversation?._id]
  );
  const firstUnreadIncomingId = useMemo(
    () => activeMessages.find((item) => senderIdOf(item) !== currentUserId && !hasReadMessage(item, currentUserId))?._id || "",
    [activeMessages, currentUserId]
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior, block: "end" });
    });
  }, []);

  const markConversationRead = useCallback(async (conversationId: string) => {
    const conversation = data.conversations.find((item) => item._id === conversationId);
    if (!conversation?.unreadCount || readPendingRef.current.has(conversationId) || !currentUserId) return;

    readPendingRef.current.add(conversationId);
    try {
      const res = await fetch("/api/ask-coach", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId }),
      });
      if (!res.ok) return;
      window.dispatchEvent(new Event(ASK_COACH_READ_EVENT));
      const readAt = new Date().toISOString();
      setData((current) => ({
        ...current,
        conversations: current.conversations.map((item) =>
          item._id === conversationId ? { ...item, unreadCount: 0, currentStatus: "Up to date" } : item
        ),
        messages: current.messages.map((item) => {
          if (conversationIdOf(item) !== conversationId || senderIdOf(item) === currentUserId || hasReadMessage(item, currentUserId)) return item;
          return { ...item, readBy: [...(item.readBy || []), { user: currentUserId, readAt }] };
        }),
      }));
    } finally {
      readPendingRef.current.delete(conversationId);
    }
  }, [currentUserId, data.conversations]);

  const handleScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    const near = element.scrollHeight - element.scrollTop - element.clientHeight <= nearBottomDistance;
    nearBottomRef.current = near;
    setIsNearBottom(near);
    if (near) {
      setHasNewMessages(false);
      if (activeConversation?._id) void markConversationRead(activeConversation._id);
    }
  }, [activeConversation?._id, markConversationRead]);

  useEffect(() => {
    const conversationId = activeConversation?._id;
    // A newly opened chat has no messages until its fetch lands; wait for them before the first scroll.
    if (!conversationId || !activeMessages.length) return;

    const requestedMessage = searchParams?.get("message");
    const lastMessage = activeMessages[activeMessages.length - 1];
    const firstOpenForConversation = initialScrollConversationRef.current !== conversationId;
    const lastChanged = Boolean(lastMessage?._id && previousLastMessageRef.current && previousLastMessageRef.current !== lastMessage._id);

    if (requestedMessage && activeMessages.some((item) => item._id === requestedMessage)) {
      window.requestAnimationFrame(() => {
        document.getElementById(`ask-coach-message-${requestedMessage}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      initialScrollConversationRef.current = conversationId;
    } else if (firstOpenForConversation) {
      scrollToBottom("auto");
      initialScrollConversationRef.current = conversationId;
      nearBottomRef.current = true;
      setIsNearBottom(true);
      setHasNewMessages(false);
      window.setTimeout(() => void markConversationRead(conversationId), 120);
    } else if (lastChanged) {
      const sentByMe = lastMessage ? senderIdOf(lastMessage) === currentUserId : false;
      if (nearBottomRef.current || sentByMe) {
        scrollToBottom(sentByMe ? "auto" : "smooth");
        setHasNewMessages(false);
        window.setTimeout(() => void markConversationRead(conversationId), 160);
      } else {
        setHasNewMessages(true);
      }
    }

    previousLastMessageRef.current = lastMessage?._id || "";
  }, [activeConversation?._id, activeMessages, currentUserId, markConversationRead, scrollToBottom, searchParams]);

  useEffect(() => {
    if (activeConversation?._id && activeConversation.unreadCount && nearBottomRef.current) {
      void markConversationRead(activeConversation._id);
    }
  }, [activeConversation?._id, activeConversation?.unreadCount, markConversationRead]);

  const canAttach = role !== "student";
  const hasDraft = Boolean(message.trim() || files.length || links.length);

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files || []);
    event.target.value = "";
    if (!picked.length) return;
    const next = [...files, ...picked];
    const problem = fileListProblem(next);
    if (problem) {
      toast.error(problem);
      return;
    }
    setFiles(next);
  }

  function addLink() {
    const url = normalizeLinkUrl(linkUrl);
    if (!url) {
      toast.error("Enter a valid web address, for example https://lichess.org/study/...");
      return;
    }
    if (links.length >= ASK_COACH_MAX_LINKS) {
      toast.error(`You can add up to ${ASK_COACH_MAX_LINKS} links to one message.`);
      return;
    }
    setLinks((current) => [...current, { url, label: linkLabel.trim() }]);
    setLinkUrl("");
    setLinkLabel("");
    setLinkFormOpen(false);
  }

  async function sendMessage() {
    if (!hasDraft || loading) return;
    setLoading(true);
    const startNewThread = Boolean(batch || receiver);
    const payload: Record<string, string> = { message };
    if (!startNewThread && activeConversation?._id) payload.conversationId = activeConversation._id;
    if (batch) payload.batch = batch;
    else if (receiver) payload.receiver = receiver;
    let requestBody: BodyInit;
    const headers: Record<string, string> = {};
    if (files.length) {
      // Multipart only when there are files; the browser sets the boundary header.
      const form = new FormData();
      Object.entries(payload).forEach(([key, value]) => form.append(key, value));
      files.forEach((file) => form.append("files", file));
      if (links.length) form.append("links", JSON.stringify(links));
      requestBody = form;
    } else {
      headers["Content-Type"] = "application/json";
      requestBody = JSON.stringify(links.length ? { ...payload, links } : payload);
    }
    const res = await fetch("/api/ask-coach", { method: "POST", headers, body: requestBody }).catch(() => null);
    setLoading(false);
    if (!res) {
      toast.error("Could not send message. Check your connection and try again.");
      return;
    }
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      toast.error(error.error || "Could not send message");
      return;
    }
    const created: MessageRecord = await res.json();
    const nextConversationId = conversationIdOf(created) || activeConversation?._id || "";
    setMessage("");
    setFiles([]);
    setLinks([]);
    setLinkFormOpen(false);
    setBatch("");
    setReceiver("");
    setHasNewMessages(false);
    nearBottomRef.current = true;
    toast.success("Message sent");
    if (nextConversationId) setActiveId(nextConversationId);
    setMobilePanel("chat");
    await load(nextConversationId);
    scrollToBottom("auto");
  }

  function handleMessageKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void sendMessage();
  }

  function openConversation(conversationId: string) {
    setActiveId(conversationId);
    setReceiver("");
    setBatch("");
    setMobilePanel("chat");
  }

  async function moderate(messageId: string, action: string) {
    const res = await fetch("/api/ask-coach/moderation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId, action, note: action === "warn" ? "Please do not share contact details or inappropriate content." : "" }),
    });
    if (!res.ok) return toast.error("Moderation action failed");
    toast.success("Moderation updated");
    await load(activeConversation?._id);
  }

  // Who is in a conversation, from the viewer's side: the other people, coach first.
  function conversationPeople(conversation: ConversationRecord) {
    const seen = new Set<string>();
    const everyone = [conversation.coach, conversation.student, ...(conversation.participants || [])].filter((person): person is NonNullable<UserRef> => {
      const key = idOf(person);
      if (!person || !key || seen.has(key) || !person.name) return false;
      seen.add(key);
      return true;
    });
    const rank = (person: NonNullable<UserRef>) => (person.role === "instructor" ? 0 : person.role === "admin" ? 1 : 2);
    const others = everyone.filter((person) => idOf(person) !== currentUserId).sort((a, b) => rank(a) - rank(b));
    const isMember = everyone.some((person) => idOf(person) === currentUserId);
    return { others, isMember };
  }

  function conversationTitle(conversation: ConversationRecord) {
    if (conversation.type === "batch") return conversation.batch?.name || conversation.title || "Batch chat";
    const { others } = conversationPeople(conversation);
    if (others.length) return others.map((person) => person.name).join(" & ");
    if (role === "student") return conversation.coach?.name || "Your coach";
    return conversation.student?.name || conversation.coach?.name || conversation.title || "Conversation";
  }

  function jumpToNewMessages() {
    if (firstUnreadIncomingId) {
      document.getElementById(`ask-coach-message-${firstUnreadIncomingId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      scrollToBottom("smooth");
    }
    setHasNewMessages(false);
    if (activeConversation?._id) window.setTimeout(() => void markConversationRead(activeConversation._id), 220);
  }

  const flaggedMessages = data.messages.filter((item) => item.flagged || item.moderationStatus === "pending");
  const canSendBatch = role === "admin" || role === "instructor";
  const totalUnread = conversations.reduce((total, conversation) => total + (conversation.unreadCount || 0), 0);
  const mobileTabs = [
    { id: "conversations" as const, label: "Chats", count: totalUnread },
    { id: "chat" as const, label: "Open chat", count: activeConversation?.unreadCount || 0 },
    { id: "compose" as const, label: role === "student" ? "Ask" : "New", count: 0 },
  ];
  const listFilters = [
    { id: "all" as const, label: "All" },
    { id: "unread" as const, label: "Unread" },
    ...(role === "student" ? [] : [{ id: "direct" as const, label: "Direct" }]),
    { id: "batch" as const, label: "Batch" },
  ];
  const visibleConversations = conversations.filter((conversation) => {
    if (listFilter === "unread") return (conversation.unreadCount || 0) > 0;
    if (listFilter === "batch") return conversation.type === "batch";
    if (listFilter === "direct") return conversation.type !== "batch";
    return true;
  });
  const activePeople = activeConversation ? conversationPeople(activeConversation) : { others: [], isMember: true };
  // An admin reading someone else's chat sees the coach's side on the right, like a transcript.
  const observing = role === "admin" && Boolean(activeConversation) && !activePeople.isMember && activeConversation?.type !== "batch";
  const tagline =
    role === "student"
      ? "Stuck on a puzzle or your homework? Ask your coach between classes. No question is too small."
      : role === "instructor"
        ? "Answer your students' questions and keep every batch in the loop between classes."
        : "Every coach and student conversation in one place, with safety moderation built in.";

  // The same draft is shown in the chat composer and the mobile "New" panel.
  const attachButtons = (
    <div className="flex items-center gap-0.5">
      <label
        title="Attach images or documents"
        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-500 transition hover:bg-brand-50 hover:text-brand"
      >
        <Paperclip size={18} />
        <span className="sr-only">Attach images or documents</span>
        <input type="file" multiple accept={ASK_COACH_ACCEPT} onChange={addFiles} className="sr-only" />
      </label>
      <button
        type="button"
        title="Add a link"
        aria-label="Add a link"
        aria-expanded={linkFormOpen}
        onClick={() => setLinkFormOpen((open) => !open)}
        className={cn(
          "inline-flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-brand-50 hover:text-brand",
          linkFormOpen ? "bg-brand-50 text-brand" : "text-slate-500"
        )}
      >
        <Link2 size={18} />
      </button>
    </div>
  );

  const attachmentTray = (linkFormOpen || files.length > 0 || links.length > 0) ? (
    <div className="mb-2 space-y-2">
      {linkFormOpen && (
        <div className="flex flex-col gap-2 rounded-xl border border-brand/15 bg-brand-50/60 p-2 sm:flex-row">
          <input
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addLink();
              }
            }}
            inputMode="url"
            autoFocus
            placeholder="Paste a link (https://...)"
            aria-label="Link address"
            className="h-10 min-w-0 flex-[2] rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand/40 focus:ring-4 focus:ring-brand/10"
          />
          <input
            value={linkLabel}
            onChange={(event) => setLinkLabel(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addLink();
              }
            }}
            maxLength={120}
            placeholder="Title (optional)"
            aria-label="Link title"
            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand/40 focus:ring-4 focus:ring-brand/10"
          />
          <button type="button" onClick={addLink} className="h-10 shrink-0 rounded-lg bg-brand px-4 text-sm font-bold text-white">Add link</button>
        </div>
      )}
      {(files.length > 0 || links.length > 0) && (
        <ul className="flex flex-wrap gap-2" aria-label="Attachments to send">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-2.5 pr-1 text-xs font-semibold text-slate-700 shadow-sm">
              {fileRuleFor(file.name)?.kind === "image" ? <ImageIcon size={14} className="shrink-0 text-brand" /> : <FileText size={14} className="shrink-0 text-brand" />}
              <span className="max-w-[12rem] truncate">{file.name}</span>
              <span className="shrink-0 text-slate-400">{formatFileSize(file.size)}</span>
              <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))} className="grid h-6 w-6 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X size={13} />
              </button>
            </li>
          ))}
          {links.map((link, index) => (
            <li key={`${link.url}-${index}`} className="flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-2.5 pr-1 text-xs font-semibold text-slate-700 shadow-sm">
              <Link2 size={14} className="shrink-0 text-brand" />
              <span className="max-w-[14rem] truncate">{link.label || link.url}</span>
              <button type="button" aria-label={`Remove link ${link.label || link.url}`} onClick={() => setLinks((current) => current.filter((_, i) => i !== index))} className="grid h-6 w-6 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;

  const newChatTarget = batch
    ? (data.targets.batches || []).find((item) => item._id === batch)?.name
    : receiver
      ? [...(data.targets.students || []), ...(data.targets.coaches || [])].find((item) => item._id === receiver)?.name
      : "";

  return (
    <div className="flex h-[calc(100dvh-72px)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_24px_70px_rgba(58,12,74,0.14)] sm:h-[calc(100dvh-88px)] sm:min-h-[560px] lg:h-[calc(100vh-92px)]">
      {/* Branded header */}
      <header className="relative flex-none overflow-hidden bg-gradient-to-r from-brand-800 via-brand-600 to-brand-400 px-4 py-4 text-white sm:px-6">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-[0.07] [background-image:repeating-conic-gradient(#fff_0%_25%,transparent_0%_50%)] [background-size:28px_28px] [mask-image:linear-gradient(to_left,black,transparent)]"
        />
        <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent text-brand-700 shadow-lg shadow-black/20">
              <MessagesSquare size={24} strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-accent-200">
                <Crown size={12} /> Envision Chess Academy
              </div>
              <h1 className="truncate text-xl font-black leading-tight sm:text-2xl">
                Ask Coach <span className="font-semibold text-white/70">· Stay connected</span>
              </h1>
              <p className="mt-0.5 hidden text-sm text-white/75 sm:block">{tagline}</p>
            </div>
          </div>
          <div className="flex w-full items-center gap-2 lg:w-auto">
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90 ring-1 ring-white/20 xl:inline-flex">
              <ShieldCheck size={14} className="text-accent" /> Safe &amp; moderated
            </span>
            <div className="relative w-full lg:w-72">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/60" size={16} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && void load()}
                className="h-10 w-full rounded-full border border-white/20 bg-white/10 pl-10 pr-3 text-sm text-white placeholder:text-white/60 outline-none transition focus:border-white/40 focus:bg-white/20"
                placeholder="Search messages"
                aria-label="Search messages"
              />
            </div>
          </div>
        </div>
        <div className="relative mt-3 grid grid-cols-3 gap-1 rounded-xl bg-black/15 p-1 lg:hidden">
          {mobileTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMobilePanel(item.id)}
              className={cn(
                "flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition",
                mobilePanel === item.id ? "bg-white text-brand shadow-sm" : "text-white/80"
              )}
            >
              {item.label}
              {item.count > 0 && <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] text-brand-700">{item.count > 9 ? "9+" : item.count}</span>}
            </button>
          ))}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[280px_minmax(0,1fr)_280px] xl:grid-cols-[320px_minmax(0,1fr)_300px]">
        {/* Conversation list */}
        <aside className={cn("order-1 min-h-0 flex-col border-r border-slate-200 bg-white lg:flex", mobilePanel === "conversations" ? "flex" : "hidden")}>
          <div className="flex-none px-4 pb-2 pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900">Chats</h2>
              {totalUnread > 0 && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">{totalUnread} unread</span>
              )}
            </div>
            <div className="mt-3 flex gap-1.5 overflow-x-auto">
              {listFilters.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setListFilter(item.id)}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition",
                    listFilter === item.id ? "bg-brand text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {visibleConversations.length ? (
              <ul className="space-y-0.5">
                {visibleConversations.map((conversation) => {
                  const active = activeConversation?._id === conversation._id;
                  const unread = conversation.unreadCount || 0;
                  const isBatch = conversation.type === "batch";
                  const { others } = conversationPeople(conversation);
                  const title = conversationTitle(conversation);
                  return (
                    <li key={conversation._id}>
                      <button
                        type="button"
                        onClick={() => openConversation(conversation._id)}
                        className={cn(
                          "group relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition",
                          active ? "bg-brand-50" : "hover:bg-slate-50"
                        )}
                      >
                        {active && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-full bg-brand" />}
                        {isBatch ? (
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-white ring-2 ring-white">
                            <Users size={18} />
                          </span>
                        ) : others.length > 1 ? (
                          <span className="relative h-11 w-11 shrink-0">
                            <Avatar name={others[0]?.name} size="sm" className="absolute left-0 top-0" />
                            <Avatar name={others[1]?.name} size="sm" className="absolute bottom-0 right-0" />
                          </span>
                        ) : (
                          <Avatar name={title} size="lg" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className={cn("truncate text-sm", unread ? "font-black text-slate-950" : "font-bold text-slate-800")}>{title}</span>
                            <span className={cn("shrink-0 text-[11px]", unread ? "font-bold text-brand" : "text-slate-400")}>
                              {conversationTime(conversation.lastMessageAt)}
                            </span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5">
                            {isBatch ? (
                              <span className="inline-flex shrink-0 items-center rounded-full bg-brand-50 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-brand-500">Batch</span>
                            ) : (
                              others.slice(0, 2).map((person) => <RoleChip key={idOf(person)} role={person.role} />)
                            )}
                            <span className={cn("min-w-0 flex-1 truncate text-xs", unread ? "font-semibold text-slate-800" : "text-slate-500")}>
                              {conversation.lastMessagePreview || (isBatch ? "Batch announcements" : "No messages yet")}
                            </span>
                            {unread > 0 && (
                              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">
                                {unread > 9 ? "9+" : unread}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mx-2 mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <Inbox size={28} className="text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-600">{listFilter === "all" ? "No conversations yet" : "Nothing here"}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {listFilter === "all" ? (role === "student" ? "Ask your coach your first question." : "Start one from New message.") : "Try another filter."}
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Chat */}
        <main className={cn("order-2 min-h-0 flex-col bg-slate-50 lg:flex", mobilePanel === "chat" ? "flex" : "hidden")}>
          <div className="flex-none border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
            {activeConversation ? (
              <div className="flex min-w-0 items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {activeConversation.type === "batch" ? (
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-white"><Users size={18} /></span>
                  ) : (
                    <span className="flex shrink-0 -space-x-3">
                      {(activePeople.others.length ? activePeople.others.slice(0, 2) : [{ name: conversationTitle(activeConversation) }]).map((person, index) => (
                        <Avatar key={index} name={person?.name} size="lg" />
                      ))}
                    </span>
                  )}
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-black text-slate-950">{conversationTitle(activeConversation)}</h2>
                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      {activeConversation.type === "batch" ? (
                        <span>Batch chat · everyone in the batch sees these messages</span>
                      ) : activePeople.others.length === 1 ? (
                        <span className="inline-flex items-center gap-1">
                          <RoleChip role={activePeople.others[0]?.role} />
                          <span>Direct chat</span>
                        </span>
                      ) : activePeople.others.length ? (
                        activePeople.others.map((person) => (
                          <span key={idOf(person)} className="inline-flex items-center gap-1">
                            <RoleChip role={person.role} />
                            <span className="truncate">{person.name}</span>
                          </span>
                        ))
                      ) : (
                        <span>Direct chat</span>
                      )}
                      {observing && <span className="inline-flex items-center gap-1 text-amber-700"><EyeOff size={12} /> Viewing as admin</span>}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {activeConversation.unreadCount ? (
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand">{activeConversation.unreadCount} unread</span>
                  ) : null}
                  <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
                    <ShieldCheck size={13} /> Monitored
                  </span>
                </div>
              </div>
            ) : (
              <h2 className="text-base font-black text-slate-950">{newChatTarget ? `New message to ${newChatTarget}` : "New message"}</h2>
            )}
          </div>

          <div ref={scrollerRef} onScroll={handleScroll} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-6">
            <div className="mx-auto max-w-3xl">
              {activeMessages.length ? activeMessages.map((item, index) => {
                const mine = senderIdOf(item) === currentUserId;
                const senderRole = item.sender?.role;
                const rightSide = mine || (observing && senderRole !== "student");
                const previous = activeMessages[index - 1];
                const next = activeMessages[index + 1];
                const showDay = !previous || dayLabel(previous.createdAt) !== dayLabel(item.createdAt);
                const showUnreadMarker = firstUnreadIncomingId === item._id;
                const sameAsPrevious =
                  !showDay && !showUnreadMarker && previous && senderIdOf(previous) === senderIdOf(item) &&
                  (validDate(item.createdAt)?.getTime() || 0) - (validDate(previous.createdAt)?.getTime() || 0) < groupGapMs;
                const nextGrouped =
                  next && senderIdOf(next) === senderIdOf(item) && dayLabel(next.createdAt) === dayLabel(item.createdAt) &&
                  firstUnreadIncomingId !== next._id &&
                  (validDate(next.createdAt)?.getTime() || 0) - (validDate(item.createdAt)?.getTime() || 0) < groupGapMs;
                const showName = !mine && !sameAsPrevious;
                const tone = mine ? "mine" : rightSide ? "staff" : "incoming";
                return (
                  <div key={item._id} className={sameAsPrevious ? "mt-0.5" : "mt-4 first:mt-0"}>
                    {showDay && (
                      <div className="sticky top-0 z-10 my-4 flex justify-center">
                        <span className="rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-slate-500 shadow-sm ring-1 ring-slate-200 backdrop-blur">
                          {dayLabel(item.createdAt)}
                        </span>
                      </div>
                    )}
                    {showUnreadMarker && (
                      <div className="my-4 flex items-center gap-3" aria-label="Unread messages start">
                        <div className="h-px flex-1 bg-brand/20" />
                        <span className="rounded-full bg-brand px-3 py-1 text-[11px] font-bold text-white shadow-sm">New messages</span>
                        <div className="h-px flex-1 bg-brand/20" />
                      </div>
                    )}
                    <div id={`ask-coach-message-${item._id}`} className={cn("flex items-end gap-2", rightSide ? "flex-row-reverse" : "flex-row")}>
                      {mine ? null : nextGrouped ? (
                        <span aria-hidden className="w-8 shrink-0" />
                      ) : (
                        <Avatar name={item.sender?.name} size="sm" className="mb-0.5 h-8 w-8" />
                      )}
                      <div className={cn("flex min-w-0 max-w-[min(80%,36rem)] flex-col", rightSide ? "items-end" : "items-start")}>
                        {showName && (
                          <div className={cn("mb-1 flex items-center gap-1.5 px-1 text-xs", rightSide && "flex-row-reverse")}>
                            <span className="font-bold text-slate-700">{item.sender?.name || "User"}</span>
                            <RoleChip role={senderRole} />
                          </div>
                        )}
                        <div
                          className={cn(
                            "min-w-0 max-w-full rounded-2xl px-3.5 py-2 shadow-sm",
                            tone === "mine" && "bg-brand text-white",
                            tone === "staff" && "bg-brand-50 text-slate-900 ring-1 ring-brand-100",
                            tone === "incoming" && "bg-white text-slate-900 ring-1 ring-slate-200/80",
                            rightSide ? (nextGrouped ? "rounded-br-md" : "rounded-br-sm") : nextGrouped ? "rounded-bl-md" : "rounded-bl-sm",
                            sameAsPrevious && (rightSide ? "rounded-tr-md" : "rounded-tl-md"),
                            item.flagged && "ring-2 ring-amber-300"
                          )}
                        >
                          {item.flagged && (
                            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700"><AlertTriangle size={12} /> Flagged</span>
                          )}
                          {item.status === "hidden" && role !== "admin" ? (
                            <div className="break-words text-sm italic leading-relaxed opacity-70">Hidden pending admin review</div>
                          ) : (
                            <>
                              {item.body ? (
                                <div className="break-words text-[14px] leading-relaxed"><MessageBody text={item.body} mine={tone === "mine"} /></div>
                              ) : null}
                              {item.attachments?.length ? <MessageAttachments attachments={item.attachments} mine={tone === "mine"} /> : null}
                            </>
                          )}
                          {item.flagReasons?.length ? <div className={cn("mt-1 text-xs", tone === "mine" ? "text-amber-100" : "text-amber-700")}>Reasons: {item.flagReasons.join(", ")}</div> : null}
                          <div className={cn("mt-0.5 flex items-center justify-end gap-1 text-[10px] font-medium", tone === "mine" ? "text-white/70" : "text-slate-400")}>
                            <span>{messageTime(item.createdAt)}</span>
                            {mine && <span title={statusLabel(item.deliveryStatus)} className={cn("inline-flex", item.deliveryStatus === "seen" ? "[&_svg]:text-accent" : "[&_svg]:text-white/70")}><MessageStatus message={item} /></span>}
                          </div>
                        </div>
                        {role === "admin" && (item.flagged || (item.moderationStatus && item.moderationStatus !== "none")) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <button onClick={() => moderate(item._id, "approve")} className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"><Check size={12} /> Approve</button>
                            <button onClick={() => moderate(item._id, "hide")} className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"><EyeOff size={12} /> Hide</button>
                            <button onClick={() => moderate(item._id, "delete")} className="inline-flex h-7 items-center gap-1 rounded-full border border-red-100 bg-white px-2.5 text-[11px] font-semibold text-red-600 hover:bg-red-50"><Trash2 size={12} /> Delete</button>
                            <button onClick={() => moderate(item._id, "warn")} className="inline-flex h-7 items-center gap-1 rounded-full border border-amber-100 bg-white px-2.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-50"><Shield size={12} /> Warn</button>
                            <button onClick={() => moderate(item._id, "review")} className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">Reviewed</button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }) : (
                <div className="mx-auto mt-10 flex max-w-sm flex-col items-center text-center">
                  <span className="grid h-16 w-16 place-items-center rounded-3xl bg-brand-50 text-brand"><MessageSquare size={28} /></span>
                  <h3 className="mt-4 text-lg font-black text-slate-900">
                    {activeConversation ? "Say hello" : role === "student" ? "Ask your coach anything" : "Start a conversation"}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {role === "student"
                      ? "Questions about a game, a puzzle or your homework? Type below and your coach will reply here."
                      : "Pick a chat on the left, or choose a person or batch under New message."}
                  </p>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
            {hasNewMessages && !isNearBottom && (
              <button
                type="button"
                onClick={jumpToNewMessages}
                className="sticky bottom-3 left-1/2 z-20 mx-auto mt-3 flex items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-bold text-white shadow-lg shadow-brand/25"
              >
                <ArrowDown size={14} /> New messages
              </button>
            )}
          </div>

          <div className="flex-none border-t border-slate-200 bg-white px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
            <div className="mx-auto max-w-3xl">
              {newChatTarget && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-accent-50 px-3 py-2 text-xs font-semibold text-accent-600 ring-1 ring-accent-200">
                  <span className="truncate">Starting a new chat with <span className="text-slate-900">{newChatTarget}</span></span>
                  <button type="button" onClick={() => { setReceiver(""); setBatch(""); }} className="shrink-0 text-slate-500 hover:text-slate-800" aria-label="Cancel new chat"><X size={14} /></button>
                </div>
              )}
              {canAttach && attachmentTray}
              <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 pl-2 transition focus-within:border-brand/40 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand/10">
                {canAttach && <div className="pb-0.5">{attachButtons}</div>}
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  onKeyDown={handleMessageKeyDown}
                  className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-slate-400"
                  placeholder={role === "student" ? "Ask your coach a question..." : "Write a message..."}
                  rows={1}
                  aria-label="Message"
                />
                <button
                  type="button"
                  disabled={loading || !hasDraft}
                  onClick={sendMessage}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white shadow-md shadow-brand/25 transition hover:bg-brand-600 disabled:bg-slate-300 disabled:shadow-none"
                >
                  <Send size={16} /> <span className="hidden sm:inline">{loading ? "Sending..." : "Send"}</span>
                </button>
              </div>
              <p className="mt-1.5 px-1 text-[11px] text-slate-400">
                Enter to send · Shift+Enter for a new line{canAttach ? " · Images, PDF, Word, Excel, PowerPoint, PGN up to 10 MB" : ""}
              </p>
            </div>
          </div>
        </main>

        {/* Side panel: new message + safety */}
        <aside className={cn("order-3 min-h-0 overflow-y-auto border-l border-slate-200 bg-white p-4 lg:block", mobilePanel === "compose" ? "block" : "hidden")}>
          <div className="space-y-4">
            <section className="rounded-2xl border border-slate-200 p-4">
              <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                <PenSquare size={16} className="text-brand" /> {role === "student" ? "Ask your coach" : "New message"}
              </h3>
              {role !== "student" && (
                <div className="mt-3 space-y-1.5">
                  <label htmlFor="ask-coach-receiver" className="block text-xs font-semibold text-slate-500">To a person</label>
                  <select id="ask-coach-receiver" value={receiver} onChange={(event) => { setReceiver(event.target.value); setBatch(""); }} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-brand/40 focus:ring-4 focus:ring-brand/10">
                    <option value="">Choose a student{role === "admin" ? " or coach" : ""}</option>
                    {(data.targets.students || []).length > 0 && (
                      <optgroup label="Students">
                        {(data.targets.students || []).map((student) => <option key={student._id} value={student._id}>{student.name}</option>)}
                      </optgroup>
                    )}
                    {role === "admin" && (data.targets.coaches || []).length > 0 && (
                      <optgroup label="Coaches">
                        {(data.targets.coaches || []).map((coach) => <option key={coach._id} value={coach._id}>{coach.name}</option>)}
                      </optgroup>
                    )}
                  </select>
                </div>
              )}
              {canSendBatch && (
                <div className="mt-3 space-y-1.5">
                  <label htmlFor="ask-coach-batch" className="block text-xs font-semibold text-slate-500">Or to a whole batch</label>
                  <select id="ask-coach-batch" value={batch} onChange={(event) => { setBatch(event.target.value); setReceiver(""); }} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-brand/40 focus:ring-4 focus:ring-brand/10">
                    <option value="">Choose a batch</option>
                    {(data.targets.batches || []).map((batchItem) => <option key={batchItem._id} value={batchItem._id}>{batchItem.name}</option>)}
                  </select>
                </div>
              )}
              {role === "student" && (
                <p className="mt-2 text-sm text-slate-500">Your message goes to your assigned coach. Announcements from your coach to your batch show up in your chats too.</p>
              )}
              {role !== "student" && (
                <p className="mt-3 text-xs text-slate-400">Pick a recipient, then type in the message box. Sending opens the new chat.</p>
              )}
              <div className="mt-4 grid gap-2 lg:hidden">
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  onKeyDown={handleMessageKeyDown}
                  className="min-h-28 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-brand/40 focus:bg-white focus:ring-4 focus:ring-brand/10"
                  placeholder={role === "student" ? "Ask your coach a question..." : "Write the new message..."}
                  rows={4}
                />
                {canAttach && attachmentTray}
                <div className="flex items-center gap-2">
                  {canAttach && attachButtons}
                  <button disabled={loading || !hasDraft} onClick={sendMessage} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white shadow-md shadow-brand/25 disabled:bg-slate-300 disabled:shadow-none"><Send size={16} /> {loading ? "Sending..." : "Send"}</button>
                </div>
              </div>
            </section>

            {role === "admin" && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                <h3 className="flex items-center justify-between gap-2 text-sm font-black text-amber-900">
                  <span className="flex items-center gap-2"><AlertTriangle size={16} /> Flagged messages</span>
                  {flaggedMessages.length > 0 && <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px]">{flaggedMessages.length}</span>}
                </h3>
                <div className="mt-3 space-y-2">
                  {flaggedMessages.length ? flaggedMessages.slice(0, 8).map((item) => (
                    <button key={item._id} onClick={() => openConversation(conversationIdOf(item))} className="w-full rounded-xl bg-white p-2.5 text-left text-xs text-amber-900 shadow-sm transition hover:shadow-md">
                      <div className="font-bold">{item.sender?.name}</div>
                      <div className="truncate text-amber-800/80">{item.body || attachmentSummary(item.attachments || [])}</div>
                    </button>
                  )) : <div className="flex items-center gap-2 text-sm text-amber-800"><Check size={15} /> All clear, nothing flagged.</div>}
                </div>
              </section>
            )}

            <section className="rounded-2xl bg-gradient-to-br from-brand-700 to-brand-500 p-4 text-white">
              <h3 className="flex items-center gap-2 text-sm font-black"><ShieldCheck size={16} className="text-accent" /> Safe messaging</h3>
              <ul className="mt-2 space-y-1.5 text-xs text-white/80">
                <li>· Keep chats about chess, classes and homework.</li>
                <li>· Don&apos;t share phone numbers, social handles or addresses.</li>
                <li>· The academy reviews flagged messages to keep everyone safe.</li>
              </ul>
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
}
