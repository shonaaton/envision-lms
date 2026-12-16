"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarPlus, CheckCircle2, Coins, Download, History, ListChecks, Loader2, MessageCircle, Minus, Package, Pencil, Plus, RotateCcw, Search, Trash2, Undo2, UserRound, Video, XCircle } from "lucide-react";
import { toast } from "sonner";
import { monthKey, monthLabel, timeLabel } from "@/lib/branch/rules";
import { creditsLabel, creditTone } from "@/lib/branch/privateClassRules";
import { cn } from "@/lib/utils";
import { Badge, BranchHeader, Drawer, EmptyState, Field, ModeBadge, MoreMenu, Panel, Stat, api, rupees, useConfirm } from "./shared";

type PrivateClass = {
  id: string;
  studentId: string;
  studentName: string;
  coachId: string;
  coachName: string;
  date: string;
  startTime: string;
  endTime: string;
  time: string;
  mode: "online" | "offline";
  meetingUrl: string;
  series: string;
  status: "scheduled" | "done" | "cancelled";
  attendance: string;
  topic: string;
  note: string;
  homeworkNote: string;
  cancelReason: string;
  creditUsed: boolean;
  markedByName: string;
};

type Student = { id: string; name: string; regNo: string; credits: number; oneToOne: boolean; upcoming: number };
type Pack = { id: string; classes: number; price: number; label: string; text: string };

type Data = {
  today: string;
  from: string;
  to: string;
  classes: PrivateClass[];
  students: Student[];
  packs: Pack[];
  coaches: { id: string; name: string; role: string }[];
  canBook: boolean;
  canSell: boolean;
};

type ClassFilter = "upcoming" | "tomark" | "past" | "all";

type Dialog =
  | { kind: "book"; studentId?: string }
  | { kind: "mark"; item: PrivateClass }
  | { kind: "edit"; item: PrivateClass }
  | { kind: "cancel"; item: PrivateClass }
  | { kind: "sell"; studentId?: string }
  | { kind: "adjust"; studentId: string }
  | { kind: "packs" }
  | { kind: "history"; studentId: string };

const ATTENDANCE: { value: string; label: string; tone: string; credit: boolean }[] = [
  { value: "present", label: "Present", tone: "border-emerald-300 bg-emerald-50 text-emerald-800", credit: true },
  { value: "late", label: "Late", tone: "border-amber-300 bg-amber-50 text-amber-900", credit: true },
  { value: "absent", label: "Absent", tone: "border-red-300 bg-red-50 text-red-800", credit: false },
  { value: "excused", label: "Excused", tone: "border-slate-300 bg-slate-50 text-slate-700", credit: false },
];

function dayHeading(date: string, today: string) {
  const label = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  if (date === today) return `Today · ${label}`;
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return date === tomorrow ? `Tomorrow · ${label}` : label;
}

function CreditBadge({ credits }: { credits: number }) {
  return <Badge tone={creditTone(credits)}>{creditsLabel(credits)}</Badge>;
}

function StatusBadge({ item }: { item: PrivateClass }) {
  if (item.status === "cancelled") return <Badge tone="muted">Cancelled</Badge>;
  if (item.status === "done") {
    const tone = item.attendance === "present" ? "good" : item.attendance === "late" ? "warn" : item.attendance === "absent" ? "bad" : "muted";
    return (
      <Badge tone={tone}>
        <span className="capitalize">{item.attendance}</span>
        {item.creditUsed ? " · 1 credit" : ""}
      </Badge>
    );
  }
  return <Badge tone="info">Booked</Badge>;
}

export default function OneToOneClient({ can }: { can: string[] }) {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"classes" | "credits" | "log">("classes");
  const [filter, setFilter] = useState<ClassFilter>("upcoming");
  const [creditFilter, setCreditFilter] = useState<"oneToOne" | "low" | "all">("oneToOne");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    try {
      setData(await api<Data>("/api/bowbazar/one-to-one"));
    } catch (error: any) {
      toast.error(error.message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const studentById = useMemo(() => new Map((data?.students || []).map((student) => [student.id, student])), [data]);
  const today = data?.today || "";
  const classes = useMemo(() => data?.classes || [], [data]);
  const toMark = classes.filter((item) => item.status === "scheduled" && item.date <= today);
  const todays = classes.filter((item) => item.date === today && item.status !== "cancelled");
  const oneToOneStudents = (data?.students || []).filter((student) => student.oneToOne);
  const low = oneToOneStudents.filter((student) => student.credits <= 0 || (student.credits <= 2 && student.upcoming > student.credits));

  const shownClasses = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = classes.filter((item) => {
      if (filter === "upcoming" && (item.date < today || item.status !== "scheduled")) return false;
      if (filter === "tomark" && !(item.status === "scheduled" && item.date <= today)) return false;
      if (filter === "past" && item.date >= today && item.status === "scheduled") return false;
      if (term && !`${item.studentName} ${item.coachName}`.toLowerCase().includes(term)) return false;
      return true;
    });
    if (filter === "past") list.reverse();
    const groups = new Map<string, PrivateClass[]>();
    for (const item of list) groups.set(item.date, [...(groups.get(item.date) || []), item]);
    return [...groups.entries()];
  }, [classes, filter, search, today]);

  const shownStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    const base = creditFilter === "all" ? data?.students || [] : creditFilter === "low" ? low : oneToOneStudents;
    return base.filter((student) => !term || `${student.name} ${student.regNo}`.toLowerCase().includes(term));
  }, [creditFilter, data, low, oneToOneStudents, search]);

  async function run(item: PrivateClass, body: Record<string, unknown>, done: string) {
    try {
      const result = await api<{ balance: number | null }>(`/api/bowbazar/one-to-one/${item.id}`, { method: "POST", json: body });
      toast.success(result.balance != null ? `${done} ${item.studentName} now has ${creditsLabel(result.balance)}.` : done);
      await load();
      return true;
    } catch (error: any) {
      toast.error(error.message);
      return false;
    }
  }

  async function remove(item: PrivateClass) {
    const ok = await confirm({
      title: "Delete this class?",
      message: `${item.studentName}, ${dayHeading(item.date, today)} at ${timeLabel(item.startTime)}. Use this only for a class booked by mistake; to call a class off, cancel it instead.${item.creditUsed ? " The credit it used goes back." : ""}`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/api/bowbazar/one-to-one/${item.id}`, { method: "DELETE" });
      toast.success("Class deleted.");
      await load();
    } catch (error: any) {
      toast.error(error.message);
    }
  }

  const close = () => setDialog(null);
  const afterSave = async () => {
    setDialog(null);
    await load();
  };

  return (
    <div className="space-y-4">
      <BranchHeader
        title="1-to-1 classes"
        subtitle="Personal classes paid from credits: one credit per class attended."
        can={can}
        actions={
          <>
            {data?.canSell && (
              <button type="button" className="btn-outline h-10" onClick={() => setDialog({ kind: "sell" })}>
                <Coins size={16} /> Sell credits
              </button>
            )}
            {data?.canBook && (
              <button type="button" className="btn-primary h-10" onClick={() => setDialog({ kind: "book" })}>
                <CalendarPlus size={16} /> Book a class
              </button>
            )}
          </>
        }
      />

      {!data ? (
        <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Today" value={todays.length} hint="1-to-1 classes" icon={<CalendarPlus size={16} />} onClick={() => { setTab("classes"); setFilter("upcoming"); }} />
            <Stat
              label="To mark"
              value={toMark.length}
              tone={toMark.length ? "warn" : "default"}
              hint="Classes held, not marked"
              icon={<CheckCircle2 size={16} />}
              active={tab === "classes" && filter === "tomark"}
              onClick={() => { setTab("classes"); setFilter("tomark"); }}
            />
            <Stat
              label="Students"
              value={oneToOneStudents.length}
              hint="On 1-to-1 classes"
              icon={<UserRound size={16} />}
              active={tab === "credits" && creditFilter === "oneToOne"}
              onClick={() => { setTab("credits"); setCreditFilter("oneToOne"); }}
            />
            <Stat
              label="Need credits"
              value={low.length}
              tone={low.length ? "bad" : "good"}
              hint="Out, owing or running short"
              icon={<Coins size={16} />}
              active={tab === "credits" && creditFilter === "low"}
              onClick={() => { setTab("credits"); setCreditFilter("low"); }}
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              {(["classes", "credits", "log"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
                  className={cn("rounded-lg px-4 py-1.5 text-sm font-bold", tab === value ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-50")}
                >
                  {value === "classes" ? "Classes" : value === "credits" ? "Credits" : "Credit log"}
                </button>
              ))}
            </div>
            <div className="relative sm:w-72">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="input !pl-9" placeholder={tab === "classes" ? "Search student or coach" : tab === "log" ? "Search student or staff" : "Search student"} value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          </div>

          {tab === "classes" ? (
            <Panel
              title="Classes"
              subtitle={`${new Date(`${data.from}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })} to ${new Date(`${data.to}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}`}
              actions={
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ["upcoming", "Coming up"],
                      ["tomark", `To mark${toMark.length ? ` (${toMark.length})` : ""}`],
                      ["past", "Past"],
                      ["all", "All"],
                    ] as [ClassFilter, string][]
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFilter(value)}
                      className={cn("rounded-full px-3 py-1 text-xs font-bold ring-1", filter === value ? "bg-brand text-white ring-brand" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              }
            >
              {!shownClasses.length ? (
                <EmptyState
                  icon={<CalendarPlus size={20} />}
                  title={filter === "tomark" ? "Every class is marked" : "No classes here"}
                  hint={filter === "upcoming" ? "Book a 1-to-1 class for a student: once, or the same time every week." : undefined}
                  action={
                    data.canBook && filter === "upcoming" ? (
                      <button type="button" className="btn-primary mt-2 h-9" onClick={() => setDialog({ kind: "book" })}>
                        <Plus size={15} /> Book a class
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {shownClasses.map(([date, items]) => (
                    <div key={date}>
                      <div className={cn("bg-slate-50 px-4 py-1.5 text-xs font-black uppercase tracking-wide", date === today ? "text-brand" : "text-slate-500")}>{dayHeading(date, today)}</div>
                      <ul className="divide-y divide-slate-100">
                        {items.map((item) => {
                          const student = studentById.get(item.studentId);
                          const canMark = item.status !== "cancelled" && item.date <= today;
                          return (
                            <li key={item.id} className={cn("flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between", item.status === "cancelled" && "opacity-60")}>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-black text-slate-950">{item.time}</span>
                                  <button type="button" className="text-sm font-bold text-brand hover:underline" onClick={() => setDialog({ kind: "history", studentId: item.studentId })}>
                                    {item.studentName}
                                  </button>
                                  {student && <CreditBadge credits={student.credits} />}
                                  <ModeBadge mode={item.mode} />
                                  <StatusBadge item={item} />
                                </div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {item.coachName ? `Coach: ${item.coachName}` : "No coach set"}
                                  {item.topic && ` · ${item.topic}`}
                                  {item.status === "cancelled" && item.cancelReason && ` · ${item.cancelReason}`}
                                  {item.status === "done" && item.markedByName && ` · marked by ${item.markedByName}`}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {item.mode === "online" && item.meetingUrl && item.status === "scheduled" && (
                                  <a href={item.meetingUrl} target="_blank" rel="noreferrer" className="btn-outline h-9 px-3 text-xs">
                                    <Video size={14} /> Join
                                  </a>
                                )}
                                {canMark && (
                                  <button type="button" className={cn("h-9 px-3 text-xs", item.status === "scheduled" ? "btn-primary" : "btn-outline")} onClick={() => setDialog({ kind: "mark", item })}>
                                    <CheckCircle2 size={14} /> {item.status === "scheduled" ? "Mark" : "Change"}
                                  </button>
                                )}
                                <MoreMenu
                                  items={[
                                    data.canBook && item.status === "scheduled" && { label: "Change date or time", icon: <Pencil size={15} />, onClick: () => setDialog({ kind: "edit", item }) },
                                    item.status === "done" && { label: "Undo the mark", icon: <Undo2 size={15} />, onClick: () => void run(item, { action: "unmark" }, "Mark undone.") },
                                    data.canBook && item.status !== "cancelled" && { label: "Cancel class", icon: <XCircle size={15} />, onClick: () => setDialog({ kind: "cancel", item }) },
                                    data.canBook && item.status === "cancelled" && { label: "Restore class", icon: <RotateCcw size={15} />, onClick: () => void run(item, { action: "restore" }, "Class restored.") },
                                    { label: "Credits and history", icon: <History size={15} />, onClick: () => setDialog({ kind: "history", studentId: item.studentId }) },
                                    data.canBook && { label: "Delete (booked by mistake)", icon: <Trash2 size={15} />, danger: true, onClick: () => void remove(item) },
                                  ]}
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ) : tab === "log" ? (
            <CreditLogPanel search={search} onOpen={(studentId) => setDialog({ kind: "history", studentId })} />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
              <Panel
                title="Credit balances"
                subtitle="One credit is used each time a student is marked present or late."
                actions={
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ["oneToOne", "1-to-1 students"],
                        ["low", `Need credits${low.length ? ` (${low.length})` : ""}`],
                        ["all", "All students"],
                      ] as ["oneToOne" | "low" | "all", string][]
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setCreditFilter(value)}
                        className={cn("rounded-full px-3 py-1 text-xs font-bold ring-1", creditFilter === value ? "bg-brand text-white ring-brand" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50")}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                }
              >
                {!shownStudents.length ? (
                  <EmptyState
                    icon={<Coins size={20} />}
                    title={creditFilter === "low" ? "Nobody is short of credits" : "No 1-to-1 students yet"}
                    hint={creditFilter === "oneToOne" ? "Sell a pack of classes or book a class, and the student shows here. Any active student can be picked from All students." : undefined}
                  />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {shownStudents.map((student) => (
                      <li key={student.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <button type="button" className="text-sm font-black text-slate-950 hover:text-brand hover:underline" onClick={() => setDialog({ kind: "history", studentId: student.id })}>
                              {student.name}
                            </button>
                            <CreditBadge credits={student.credits} />
                          </div>
                          <div className="text-xs text-slate-500">
                            {student.regNo && `${student.regNo} · `}
                            {student.upcoming ? `${student.upcoming} class${student.upcoming === 1 ? "" : "es"} booked ahead` : "No class booked ahead"}
                            {student.upcoming > Math.max(0, student.credits) && <span className="font-bold text-amber-700"> · not enough credits for them</span>}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {data.canSell && (
                            <button type="button" className="btn-primary h-9 px-3 text-xs" onClick={() => setDialog({ kind: "sell", studentId: student.id })}>
                              <Coins size={14} /> Sell
                            </button>
                          )}
                          <MoreMenu
                            items={[
                              data.canBook && { label: "Book a class", icon: <CalendarPlus size={15} />, onClick: () => setDialog({ kind: "book", studentId: student.id }) },
                              data.canSell && { label: "Add or take credits", icon: <Plus size={15} />, onClick: () => setDialog({ kind: "adjust", studentId: student.id }) },
                              { label: "Credits and history", icon: <History size={15} />, onClick: () => setDialog({ kind: "history", studentId: student.id }) },
                            ]}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel
                title="Packs on sale"
                subtitle="Picked from when selling; any other count or price can be typed."
                actions={
                  data.canSell ? (
                    <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => setDialog({ kind: "packs" })}>
                      <Pencil size={13} /> Edit
                    </button>
                  ) : undefined
                }
              >
                {!data.packs.length ? (
                  <EmptyState icon={<Package size={20} />} title="No packs set" hint="Add the packs the centre sells, such as 4, 8 or 12 classes." />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {data.packs.map((pack) => (
                      <li key={pack.id} className="px-4 py-2.5 text-sm font-semibold text-slate-800">
                        {pack.text}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          )}

          {dialog?.kind === "book" && <BookDialog data={data} studentId={dialog.studentId} onClose={close} onSaved={afterSave} />}
          {dialog?.kind === "edit" && <BookDialog data={data} item={dialog.item} onClose={close} onSaved={afterSave} />}
          {dialog?.kind === "mark" && (
            <MarkDialog item={dialog.item} credits={studentById.get(dialog.item.studentId)?.credits ?? 0} onClose={close} onSave={(body) => run(dialog.item, body, "Saved.").then((ok) => ok && close())} />
          )}
          {dialog?.kind === "cancel" && (
            <CancelDialog item={dialog.item} onClose={close} onSave={(reason) => run(dialog.item, { action: "cancel", reason }, "Class cancelled.").then((ok) => ok && close())} />
          )}
          {dialog?.kind === "sell" && <SellDialog data={data} studentId={dialog.studentId} onClose={close} onSaved={afterSave} />}
          {dialog?.kind === "adjust" && studentById.get(dialog.studentId) && <AdjustDialog student={studentById.get(dialog.studentId)!} onClose={close} onSaved={afterSave} />}
          {dialog?.kind === "packs" && <PacksDialog packs={data.packs} onClose={close} onSaved={afterSave} />}
          {dialog?.kind === "history" && <CreditHistoryDrawer studentId={dialog.studentId} onClose={close} />}
        </>
      )}
      {confirmDialog}
    </div>
  );
}

function StudentSelect({ students, value, onChange }: { students: Student[]; value: string; onChange: (id: string) => void }) {
  return (
    <select className="input" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose a student…</option>
      {students.map((student) => (
        <option key={student.id} value={student.id}>
          {student.name}
          {student.regNo ? ` (${student.regNo})` : ""} · {creditsLabel(student.credits)}
        </option>
      ))}
    </select>
  );
}

function BookDialog({ data, studentId, item, onClose, onSaved }: { data: Data; studentId?: string; item?: PrivateClass; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    studentId: item?.studentId || studentId || "",
    date: item?.date || data.today,
    startTime: item?.startTime || "17:00",
    endTime: item?.endTime || "18:00",
    coachId: item?.coachId || "",
    mode: item?.mode || "offline",
    meetingUrl: item?.meetingUrl || "",
    repeatWeeks: "1",
  });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const student = data.students.find((entry) => entry.id === form.studentId);
  const weeks = Math.max(1, Math.min(26, Number(form.repeatWeeks) || 1));

  async function save() {
    setSaving(true);
    try {
      if (item) {
        await api(`/api/bowbazar/one-to-one/${item.id}`, { method: "POST", json: { action: "edit", ...form } });
        toast.success("Class changed.");
      } else {
        const result = await api<{ created: number }>("/api/bowbazar/one-to-one", { method: "POST", json: { ...form, repeatWeeks: weeks } });
        toast.success(`Booked ${result.created} class${result.created === 1 ? "" : "es"}.`);
      }
      onSaved();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      title={item ? "Change the class" : "Book a 1-to-1 class"}
      subtitle={item ? item.studentName : "One class, or the same time every week."}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline h-10" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary h-10" disabled={saving || !form.studentId} onClick={() => void save()}>
            {saving && <Loader2 size={15} className="animate-spin" />} {item ? "Save" : weeks > 1 ? `Book ${weeks} classes` : "Book class"}
          </button>
        </>
      }
    >
      {!item && (
        <Field label="Student">
          <StudentSelect students={data.students} value={form.studentId} onChange={(value) => set({ studentId: value })} />
        </Field>
      )}
      {student && !item && (
        <div className={cn("rounded-lg px-3 py-2 text-sm", student.credits >= weeks + student.upcoming ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900")}>
          {student.name} has <b>{creditsLabel(student.credits)}</b>
          {student.upcoming ? ` and ${student.upcoming} class${student.upcoming === 1 ? "" : "es"} already booked` : ""}.
          {student.credits < weeks + student.upcoming && " The class can still be booked; sell a pack before it runs out."}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date">
          <input type="date" className="input" value={form.date} onChange={(event) => set({ date: event.target.value })} />
        </Field>
        <Field label="Starts">
          <input type="time" className="input" value={form.startTime} onChange={(event) => set({ startTime: event.target.value })} />
        </Field>
        <Field label="Ends">
          <input type="time" className="input" value={form.endTime} onChange={(event) => set({ endTime: event.target.value })} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Coach">
          <select className="input" value={form.coachId} onChange={(event) => set({ coachId: event.target.value })}>
            <option value="">Not set yet</option>
            {data.coaches.map((coach) => (
              <option key={coach.id} value={coach.id}>
                {coach.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Where">
          <select className="input" value={form.mode} onChange={(event) => set({ mode: event.target.value as "online" | "offline" })}>
            <option value="offline">At the centre</option>
            <option value="online">Online</option>
          </select>
        </Field>
      </div>
      {form.mode === "online" && (
        <Field label="Meeting link" hint="The family sees a Join button on their page.">
          <input className="input" placeholder="https://meet.google.com/…" value={form.meetingUrl} onChange={(event) => set({ meetingUrl: event.target.value })} />
        </Field>
      )}
      {!item && (
        <Field label="Repeat every week for" hint="1 = just this date. Up to 26 weeks; each class can be moved or cancelled on its own later.">
          <div className="flex items-center gap-2">
            <input type="number" min={1} max={26} className="input w-24" value={form.repeatWeeks} onChange={(event) => set({ repeatWeeks: event.target.value })} />
            <span className="text-sm text-slate-500">week{weeks === 1 ? "" : "s"}</span>
          </div>
        </Field>
      )}
    </Drawer>
  );
}

function MarkDialog({ item, credits, onClose, onSave }: { item: PrivateClass; credits: number; onClose: () => void; onSave: (body: Record<string, unknown>) => Promise<unknown> }) {
  const [attendance, setAttendance] = useState(item.attendance || "present");
  const [topic, setTopic] = useState(item.topic);
  const [note, setNote] = useState(item.note);
  const [homeworkNote, setHomeworkNote] = useState(item.homeworkNote);
  const [saving, setSaving] = useState(false);
  const usesNow = ATTENDANCE.find((option) => option.value === attendance)?.credit || false;
  const after = credits + (item.creditUsed ? 1 : 0) - (usesNow ? 1 : 0);

  return (
    <Drawer
      title="Mark the class"
      subtitle={`${item.studentName} · ${item.date} · ${item.time}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline h-10" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn-primary h-10"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave({ action: "mark", attendance, topic, note, homeworkNote });
              setSaving(false);
            }}
          >
            {saving && <Loader2 size={15} className="animate-spin" />} Save
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ATTENDANCE.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setAttendance(option.value)}
            className={cn("rounded-xl border-2 px-3 py-2.5 text-sm font-black", attendance === option.value ? option.tone : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50")}
          >
            {option.label}
            <span className="block text-[11px] font-semibold opacity-75">{option.credit ? "uses 1 credit" : "no credit"}</span>
          </button>
        ))}
      </div>
      <div className={cn("rounded-lg px-3 py-2 text-sm", after < 0 ? "bg-red-50 text-red-900" : "bg-slate-50 text-slate-700")}>
        Balance after saving: <b>{creditsLabel(after)}</b>
        {after < 0 && ". The class is still recorded; the family owes it until a pack is sold."}
      </div>
      <Field label="What was taught">
        <input className="input" value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="e.g. Rook endgames" />
      </Field>
      <Field label="Note for the family" hint="Shown on the student's page.">
        <textarea className="input min-h-[70px]" value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <Field label="Homework">
        <input className="input" value={homeworkNote} onChange={(event) => setHomeworkNote(event.target.value)} />
      </Field>
    </Drawer>
  );
}

function CancelDialog({ item, onClose, onSave }: { item: PrivateClass; onClose: () => void; onSave: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <Drawer
      title="Cancel this class?"
      subtitle={`${item.studentName} · ${item.date} · ${item.time}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline h-10" onClick={onClose}>Keep it</button>
          <button
            type="button"
            className="btn-primary h-10 bg-red-700 hover:bg-red-800"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave(reason);
              setSaving(false);
            }}
          >
            Cancel class
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">A cancelled class uses no credit{item.creditUsed ? ", so the credit it used goes back" : ""}. It stays in the list and can be restored.</p>
      <Field label="Reason (optional)">
        <input className="input" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Coach unwell" />
      </Field>
    </Drawer>
  );
}

function SellDialog({ data, studentId, onClose, onSaved }: { data: Data; studentId?: string; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    studentId: studentId || "",
    classes: data.packs[0] ? String(data.packs[0].classes) : "",
    price: data.packs[0] ? String(data.packs[0].price / 100) : "",
    label: "",
    paidNow: true,
    mode: "cash",
    reference: "",
  });
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ whatsappLink?: string; receiptNo?: string; whatsappSent?: boolean } | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const student = data.students.find((entry) => entry.id === form.studentId);
  const classes = Math.floor(Number(form.classes)) || 0;
  const price = Number(form.price) || 0;

  async function save() {
    setSaving(true);
    try {
      const result = await api<{ balance: number; month: string; receipt: { receiptNo: string; whatsappLink?: string; whatsappSent?: boolean } | null }>("/api/bowbazar/one-to-one/credits", {
        method: "POST",
        json: {
          action: "sell",
          studentId: form.studentId,
          classes: form.classes,
          price: form.price,
          label: form.label,
          ...(form.paidNow && price > 0 ? { payment: { mode: form.mode, reference: form.reference } } : {}),
        },
      });
      toast.success(
        `${student?.name || "Student"} now has ${creditsLabel(result.balance)}.` +
          (result.receipt ? ` Receipt ${result.receipt.receiptNo}.` : price > 0 ? " The price is on this month's bill in Fees." : "")
      );
      if (result.receipt?.whatsappLink && !result.receipt.whatsappSent) setDone(result.receipt);
      else onSaved();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <Drawer title="Credits added" onClose={onSaved} footer={<button type="button" className="btn-primary h-10" onClick={onSaved}>Done</button>}>
        <p className="text-sm text-slate-600">Receipt {done.receiptNo} was saved and emailed where the family has an email. Send it on WhatsApp too:</p>
        <a href={done.whatsappLink} target="_blank" rel="noreferrer" className="btn-outline h-10">
          <MessageCircle size={16} /> Open WhatsApp with the receipt
        </a>
      </Drawer>
    );
  }

  return (
    <Drawer
      title="Sell 1-to-1 credits"
      subtitle="The price goes on the student's bill for this month, so it shows in Fees, receipts and reminders."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline h-10" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary h-10" disabled={saving || !form.studentId || classes < 1} onClick={() => void save()}>
            {saving && <Loader2 size={15} className="animate-spin" />} Add {classes || ""} credit{classes === 1 ? "" : "s"}
          </button>
        </>
      }
    >
      <Field label="Student">
        <StudentSelect students={data.students} value={form.studentId} onChange={(value) => set({ studentId: value })} />
      </Field>
      {student && (
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          Now: <b>{creditsLabel(student.credits)}</b> → after: <b>{creditsLabel(student.credits + classes)}</b>
          {student.credits < 0 && " (the classes owed are taken from the new pack)"}
        </div>
      )}
      {data.packs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.packs.map((pack) => {
            const chosen = classes === pack.classes && Math.round(price * 100) === pack.price;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => set({ classes: String(pack.classes), price: String(pack.price / 100), label: pack.label })}
                className={cn("rounded-xl border-2 px-3 py-2 text-left text-sm", chosen ? "border-brand bg-brand-50" : "border-slate-200 hover:bg-slate-50")}
              >
                <span className="block font-black text-slate-900">{pack.label || `${pack.classes} classes`}</span>
                <span className="text-xs text-slate-500">{pack.classes} for {rupees(pack.price)}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Classes">
          <input type="number" min={1} className="input" value={form.classes} onChange={(event) => set({ classes: event.target.value })} />
        </Field>
        <Field label="Price (₹)" hint="0 for free classes.">
          <input inputMode="decimal" className="input" value={form.price} onChange={(event) => set({ price: event.target.value })} />
        </Field>
      </div>
      {price > 0 && (
        <div className="space-y-3 rounded-lg border border-slate-200 p-3">
          <label className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <input type="checkbox" checked={form.paidNow} onChange={(event) => set({ paidNow: event.target.checked })} />
            Payment received now
          </label>
          {form.paidNow ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Paid by">
                <select className="input" value={form.mode} onChange={(event) => set({ mode: event.target.value })}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank">Bank transfer</option>
                </select>
              </Field>
              <Field label="Reference (optional)">
                <input className="input" value={form.reference} onChange={(event) => set({ reference: event.target.value })} />
              </Field>
            </div>
          ) : (
            <p className="text-xs text-slate-500">The credits are added now and the price waits on this month&apos;s bill until it is collected in Fees.</p>
          )}
        </div>
      )}
    </Drawer>
  );
}

function AdjustDialog({ student, onClose, onSaved }: { student: Student; onClose: () => void; onSaved: () => void }) {
  const [direction, setDirection] = useState<1 | -1>(1);
  const [count, setCount] = useState("1");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const change = direction * (Math.floor(Number(count)) || 0);

  async function save() {
    setSaving(true);
    try {
      const result = await api<{ balance: number }>("/api/bowbazar/one-to-one/credits", { method: "POST", json: { action: "adjust", studentId: student.id, change, reason } });
      toast.success(`${student.name} now has ${creditsLabel(result.balance)}.`);
      onSaved();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      title="Add or take credits"
      subtitle={`${student.name} · ${creditsLabel(student.credits)}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline h-10" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary h-10" disabled={saving || !change || !reason.trim()} onClick={() => void save()}>
            Save
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">For a free class or a correction. No money is charged; to sell classes use Sell.</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => setDirection(1)} className={cn("flex-1 rounded-xl border-2 py-2 text-sm font-black", direction === 1 ? "border-emerald-400 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-500")}>
          <Plus size={14} className="inline" /> Add
        </button>
        <button type="button" onClick={() => setDirection(-1)} className={cn("flex-1 rounded-xl border-2 py-2 text-sm font-black", direction === -1 ? "border-red-300 bg-red-50 text-red-800" : "border-slate-200 text-slate-500")}>
          <Minus size={14} className="inline" /> Take away
        </button>
      </div>
      <Field label="Credits">
        <input type="number" min={1} className="input" value={count} onChange={(event) => setCount(event.target.value)} />
      </Field>
      <Field label="Reason">
        <input className="input" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Free trial class" />
      </Field>
      <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
        After: <b>{creditsLabel(student.credits + change)}</b>
      </div>
    </Drawer>
  );
}

function PacksDialog({ packs, onClose, onSaved }: { packs: Pack[]; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState(
    packs.length ? packs.map((pack) => ({ classes: String(pack.classes), price: String(pack.price / 100), label: pack.label })) : [{ classes: "4", price: "", label: "" }, { classes: "8", price: "", label: "" }]
  );
  const [saving, setSaving] = useState(false);
  const update = (index: number, patch: Partial<(typeof rows)[number]>) => setRows((current) => current.map((row, at) => (at === index ? { ...row, ...patch } : row)));

  async function save() {
    setSaving(true);
    try {
      await api("/api/bowbazar/one-to-one/credits", { method: "POST", json: { action: "packs", packs: rows } });
      toast.success("Packs saved.");
      onSaved();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      title="Packs on sale"
      subtitle="Shown as quick picks when selling credits."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline h-10" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary h-10" disabled={saving} onClick={() => void save()}>
            Save packs
          </button>
        </>
      }
    >
      {rows.map((row, index) => (
        <div key={index} className="grid grid-cols-[1fr_1fr_1.4fr_auto] items-end gap-2">
          <Field label="Classes">
            <input type="number" min={1} className="input" value={row.classes} onChange={(event) => update(index, { classes: event.target.value })} />
          </Field>
          <Field label="Price (₹)">
            <input inputMode="decimal" className="input" value={row.price} onChange={(event) => update(index, { price: event.target.value })} />
          </Field>
          <Field label="Name (optional)">
            <input className="input" value={row.label} placeholder="Monthly pack" onChange={(event) => update(index, { label: event.target.value })} />
          </Field>
          <button type="button" className="btn-outline mb-0.5 h-10 px-2.5" aria-label="Remove pack" onClick={() => setRows((current) => current.filter((_, at) => at !== index))}>
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      {rows.length < 12 && (
        <button type="button" className="btn-outline h-9" onClick={() => setRows((current) => [...current, { classes: "", price: "", label: "" }])}>
          <Plus size={15} /> Add a pack
        </button>
      )}
    </Drawer>
  );
}

type History = {
  student: { id: string; name: string; credits: number };
  entries: { id: string; at: string; change: number; balanceAfter: number; kind: string; note: string; amount: number; byName: string }[];
  classes: PrivateClass[];
};

const KIND_LABEL: Record<string, string> = {
  purchase: "Pack sold",
  class: "Class taken",
  class_returned: "Credit back",
  pack_removed: "Pack removed",
  adjust: "Adjusted by hand",
};

export function CreditHistoryDrawer({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const [history, setHistory] = useState<History | null>(null);
  useEffect(() => {
    api<History>(`/api/bowbazar/one-to-one/credits/${studentId}`)
      .then(setHistory)
      .catch((error) => toast.error(error.message));
  }, [studentId]);

  return (
    <Drawer side wide title={history?.student.name || "Credits"} subtitle={history ? creditsLabel(history.student.credits) : undefined} onClose={onClose}>
      {!history ? (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      ) : (
        <>
          <CreditSummary entries={history.entries} balance={history.student.credits} />
          <section>
            <h3 className="mb-2 text-sm font-black text-slate-900">Credit history</h3>
            {!history.entries.length ? (
              <p className="text-sm text-slate-500">No credits sold or used yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {history.entries.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">
                        {KIND_LABEL[entry.kind] || entry.kind}
                        {entry.kind === "purchase" && entry.amount > 0 && <span className="font-semibold text-slate-500"> · {rupees(entry.amount)}</span>}
                      </div>
                      <div className="text-xs text-slate-500">
                        {entry.note}
                        {entry.byName && ` · ${entry.byName}`} · {new Date(entry.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className={cn("font-black", entry.change > 0 ? "text-emerald-700" : "text-red-700")}>{entry.change > 0 ? `+${entry.change}` : entry.change}</div>
                      <div className="text-[11px] text-slate-400">left {entry.balanceAfter}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-sm font-black text-slate-900">1-to-1 classes</h3>
            {!history.classes.length ? (
              <p className="text-sm text-slate-500">No classes booked yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {history.classes.map((item) => (
                  <li key={item.id} className="px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {new Date(`${item.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} · {timeLabel(item.startTime)}
                      </span>
                      <StatusBadge item={item} />
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.coachName || "No coach set"}
                      {item.topic && ` · ${item.topic}`}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </Drawer>
  );
}

/** Bought, used and adjusted totals over a student's whole history. */
function CreditSummary({ entries, balance }: { entries: History["entries"]; balance: number }) {
  let bought = 0;
  let used = 0;
  let adjusted = 0;
  for (const entry of entries) {
    if (entry.kind === "purchase" || entry.kind === "pack_removed") bought += entry.change;
    else if (entry.kind === "class" || entry.kind === "class_returned") used -= entry.change;
    else adjusted += entry.change;
  }
  const cells: [string, string, string][] = [
    ["Bought", String(bought), "text-emerald-700"],
    ["Used", String(used), "text-slate-900"],
    ["By hand", adjusted > 0 ? `+${adjusted}` : String(adjusted), adjusted ? "text-amber-700" : "text-slate-900"],
    ["Left", String(balance), balance < 0 ? "text-red-700" : "text-brand"],
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {cells.map(([label, value, tone]) => (
        <div key={label} className="rounded-lg border border-slate-200 px-2 py-2 text-center">
          <div className={cn("text-lg font-black", tone)}>{value}</div>
          <div className="text-[11px] font-semibold text-slate-500">{label}</div>
        </div>
      ))}
    </div>
  );
}

type LogEntry = {
  id: string;
  at: string;
  studentId: string;
  studentName: string;
  regNo: string;
  studentActive: boolean;
  balanceNow: number;
  change: number;
  balanceAfter: number;
  kind: string;
  note: string;
  amount: number;
  byName: string;
};

type CreditLogData = {
  month: string;
  totals: Record<string, { count: number; credits: number; amount: number }>;
  truncated: boolean;
  entries: LogEntry[];
};

const LOG_FILTERS: [string, string][] = [
  ["", "Everything"],
  ["purchase", "Packs sold"],
  ["class", "Classes taken"],
  ["class_returned", "Credits back"],
  ["pack_removed", "Packs removed"],
  ["adjust", "By hand"],
];

const atLabel = (at: string) =>
  new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Every credit movement in the branch for a month: the monitor for credits. */
function CreditLogPanel({ search, onOpen }: { search: string; onOpen: (studentId: string) => void }) {
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [kind, setKind] = useState("");
  const [log, setLog] = useState<CreditLogData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    api<CreditLogData>(`/api/bowbazar/one-to-one/credits?month=${month}${kind ? `&kind=${kind}` : ""}`)
      .then((result) => live && setLog(result))
      .catch((error) => toast.error(error.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [month, kind]);

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (log?.entries || []).filter((entry) => !term || `${entry.studentName} ${entry.regNo} ${entry.byName}`.toLowerCase().includes(term));
  }, [log, search]);

  function download() {
    const rows = [
      ["When", "Student", "Reg no", "What", "Change", "Balance after", "Pack price (Rs)", "Note", "By"],
      ...shown.map((entry) => [
        new Date(entry.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        entry.studentName,
        entry.regNo,
        KIND_LABEL[entry.kind] || entry.kind,
        entry.change,
        entry.balanceAfter,
        entry.amount ? entry.amount / 100 : "",
        entry.note,
        entry.byName,
      ]),
    ];
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\n")], { type: "text/csv" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `bowbazar-credit-log-${month}${kind ? `-${kind}` : ""}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const totals = log?.totals;
  const sold = totals?.purchase;
  const used = totals ? -(totals.class.credits + totals.class_returned.credits) : 0;
  const byHand = totals?.adjust;

  return (
    <Panel
      title="Credit log"
      subtitle={`Every credit sold, used, returned or changed by hand in ${monthLabel(month)}.`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input type="month" className="input h-8 w-40 text-xs" value={month} max={monthKey(new Date())} onChange={(event) => event.target.value && setMonth(event.target.value)} aria-label="Month" />
          <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={download} disabled={!shown.length}>
            <Download size={13} /> Download
          </button>
        </div>
      }
    >
      {totals && (
        <div className="grid grid-cols-2 gap-2 border-b border-slate-100 p-4 sm:grid-cols-4">
          <LogStat label="Credits sold" value={`+${sold?.credits || 0}`} hint={`${sold?.count || 0} pack${sold?.count === 1 ? "" : "s"}${sold?.amount ? ` · ${rupees(sold.amount)}` : ""}`} onClick={() => setKind("purchase")} />
          <LogStat label="Credits used" value={String(used)} hint={`${totals.class.count} taken, ${totals.class_returned.count} back`} onClick={() => setKind("class")} />
          <LogStat
            label="Changed by hand"
            value={byHand?.credits ? (byHand.credits > 0 ? `+${byHand.credits}` : String(byHand.credits)) : "0"}
            hint={`${byHand?.count || 0} change${byHand?.count === 1 ? "" : "s"}`}
            warn={Boolean(byHand?.count)}
            onClick={() => setKind("adjust")}
          />
          <LogStat label="Packs removed" value={String(totals.pack_removed.credits)} hint={`${totals.pack_removed.count} from Fees`} warn={Boolean(totals.pack_removed.count)} onClick={() => setKind("pack_removed")} />
        </div>
      )}
      <div className="flex flex-wrap gap-1 px-4 pt-3">
        {LOG_FILTERS.map(([value, label]) => (
          <button
            key={value || "all"}
            type="button"
            onClick={() => setKind(value)}
            className={cn("rounded-full px-3 py-1 text-xs font-bold ring-1", kind === value ? "bg-brand text-white ring-brand" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50")}
          >
            {label}
          </button>
        ))}
      </div>
      {loading && !log ? (
        <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      ) : !shown.length ? (
        <EmptyState icon={<ListChecks size={20} />} title="Nothing here" hint={`No credit movements${kind ? " of this kind" : ""} in ${monthLabel(month)}${search ? " for that search" : ""}.`} />
      ) : (
        <ul className={cn("mt-3 divide-y divide-slate-100 border-t border-slate-100", loading && "opacity-60")}>
          {shown.map((entry) => (
            <li key={entry.id} className={cn("flex items-start justify-between gap-3 px-4 py-2.5 text-sm", (entry.kind === "adjust" || entry.kind === "pack_removed") && "bg-amber-50/60")}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="font-black text-slate-950 hover:text-brand hover:underline" onClick={() => onOpen(entry.studentId)}>
                    {entry.studentName}
                  </button>
                  {entry.regNo && <span className="text-xs text-slate-400">{entry.regNo}</span>}
                  {!entry.studentActive && <Badge tone="muted">Inactive</Badge>}
                  <span className="font-bold text-slate-700">
                    {KIND_LABEL[entry.kind] || entry.kind}
                    {entry.kind === "purchase" && entry.amount > 0 && <span className="font-semibold text-slate-500"> · {rupees(entry.amount)}</span>}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {[entry.note, entry.byName ? `by ${entry.byName}` : "", atLabel(entry.at)].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className={cn("font-black", entry.change > 0 ? "text-emerald-700" : "text-red-700")}>{entry.change > 0 ? `+${entry.change}` : entry.change}</div>
                <div className="text-[11px] text-slate-400">left {entry.balanceAfter}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {log?.truncated && <p className="px-4 py-2 text-xs text-amber-700">Showing the latest 2,000 movements of the month.</p>}
    </Panel>
  );
}

function LogStat({ label, value, hint, warn, onClick }: { label: string; value: string; hint: string; warn?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-lg border px-3 py-2 text-left hover:bg-slate-50", warn ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white")}>
      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</div>
      <div className={cn("text-xl font-black", warn ? "text-amber-800" : "text-slate-950")}>{value}</div>
      <div className="text-[11px] text-slate-500">{hint}</div>
    </button>
  );
}
