import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Inbox, MessageCircle, Send } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/_admin/admin/messages")({
  component: AdminMessagesPage,
  head: () => ({
    meta: [
      { title: "Pesan Pelanggan — Admin Aneka Ban Cikupa" },
      { name: "description", content: "Baca pertanyaan pelanggan dan kirim balasan sebagai admin Aneka Ban Cikupa." },
      { property: "og:title", content: "Pesan Pelanggan — Admin Aneka Ban Cikupa" },
      { property: "og:description", content: "Kotak masuk pesan pelanggan Aneka Ban Cikupa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

type SupportMessage = Database["public"]["Tables"]["support_messages"]["Row"];
type CustomerProfile = { id: string; full_name: string | null; email: string | null };

function AdminMessagesPage() {
  const [adminId, setAdminId] = useState<string | null>(null);
  const [rows, setRows] = useState<SupportMessage[]>([]);
  const [profiles, setProfiles] = useState<Map<string, CustomerProfile>>(new Map());
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [thread, setThread] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [sending, setSending] = useState(false);

  async function loadInbox() {
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    setAdminId(userData.user?.id ?? null);

    const { data, error } = await supabase
      .from("support_messages")
      .select("id, customer_id, sender_id, body, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(1000);

    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }

    const messages = data ?? [];
    setRows(messages);
    const customerIds = [...new Set(messages.map((message) => message.customer_id))];
    if (customerIds.length > 0) {
      const { data: profileRows, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", customerIds);
      if (profileError) toast.error(profileError.message);
      setProfiles(new Map((profileRows ?? []).map((profile) => [profile.id, profile])));
    } else {
      setProfiles(new Map());
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadInbox();
  }, []);

  const conversations = useMemo(() => {
    const latestByCustomer = new Map<string, SupportMessage>();
    for (const message of rows) {
      if (!latestByCustomer.has(message.customer_id)) latestByCustomer.set(message.customer_id, message);
    }
    return [...latestByCustomer.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [rows]);

  function unreadCount(customerId: string) {
    return rows.filter((message) => message.customer_id === customerId && message.sender_id === customerId && message.read_at === null).length;
  }

  async function openConversation(customerId: string) {
    setSelectedCustomerId(customerId);
    setThreadLoading(true);
    const { data, error } = await supabase
      .from("support_messages")
      .select("id, customer_id, sender_id, body, read_at, created_at")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      toast.error(error.message);
      setThreadLoading(false);
      return;
    }

    const messages = [...(data ?? [])].reverse();
    const readAt = new Date().toISOString();
    const unreadIncomingIds = messages
      .filter((message) => message.sender_id === customerId && message.read_at === null)
      .map((message) => message.id);

    if (unreadIncomingIds.length > 0) {
      const { error: readError } = await supabase
        .from("support_messages")
        .update({ read_at: readAt })
        .in("id", unreadIncomingIds);
      if (readError) toast.error("Percakapan terbuka, tetapi status baca belum tersimpan.");
    }

    const unreadSet = new Set(unreadIncomingIds);
    const updatedMessages = messages.map((message) => unreadSet.has(message.id) ? { ...message, read_at: readAt } : message);
    setThread(updatedMessages);
    setRows((current) => current.map((message) => unreadSet.has(message.id) ? { ...message, read_at: readAt } : message));
    setThreadLoading(false);
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!adminId || !selectedCustomerId || !body || sending) return;

    setSending(true);
    const { data, error } = await supabase
      .from("support_messages")
      .insert({ customer_id: selectedCustomerId, sender_id: adminId, body })
      .select("id, customer_id, sender_id, body, read_at, created_at")
      .single();

    if (error) {
      toast.error(error.message);
    } else {
      setThread((current) => [...current, data]);
      setRows((current) => [data, ...current]);
      setDraft("");
    }
    setSending(false);
  }

  const selectedProfile = selectedCustomerId ? profiles.get(selectedCustomerId) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">Pesan Pelanggan</h1>
          <p className="mt-1 text-sm text-muted-foreground">Tanggapi pertanyaan pelanggan dari kotak masuk ini.</p>
        </div>
        <Button variant="outline" onClick={() => void loadInbox()} disabled={loading} className="gap-2">
          <MessageCircle className="h-4 w-4" /> Muat ulang
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="font-semibold">Kotak masuk</h2>
            <Badge variant="secondary">{conversations.length}</Badge>
          </div>
          <div className="max-h-[560px] overflow-y-auto p-2">
            {loading ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">Memuat pesan…</p>
            ) : conversations.length === 0 ? (
              <div className="px-3 py-10 text-center">
                <Inbox className="mx-auto h-8 w-8 text-muted-foreground/60" />
                <p className="mt-3 text-sm text-muted-foreground">Belum ada pesan pelanggan.</p>
              </div>
            ) : conversations.map((message) => {
              const profile = profiles.get(message.customer_id);
              const name = profile?.full_name || profile?.email || "Pelanggan";
              const unread = unreadCount(message.customer_id);
              return (
                <Button
                  key={message.customer_id}
                  variant="ghost"
                  onClick={() => void openConversation(message.customer_id)}
                  className={`h-auto w-full justify-start whitespace-normal rounded-md px-3 py-3 text-left ${selectedCustomerId === message.customer_id ? "bg-muted" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{name}</span>
                      {unread > 0 && <Badge className="shrink-0">{unread}</Badge>}
                    </span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">{message.body}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {new Date(message.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </span>
                </Button>
              );
            })}
          </div>
        </Card>

        <Card className="flex min-h-[480px] flex-col overflow-hidden">
          {selectedCustomerId ? (
            <>
              <div className="border-b px-4 py-3 md:px-5">
                <h2 className="font-semibold">{selectedProfile?.full_name || selectedProfile?.email || "Pelanggan"}</h2>
                {selectedProfile?.email && <p className="mt-0.5 text-xs text-muted-foreground">{selectedProfile.email}</p>}
              </div>
              <div className="flex min-h-[300px] flex-1 flex-col gap-3 overflow-y-auto p-4 md:p-5" aria-live="polite">
                {threadLoading ? (
                  <p className="m-auto text-sm text-muted-foreground">Memuat percakapan…</p>
                ) : thread.length === 0 ? (
                  <p className="m-auto text-sm text-muted-foreground">Belum ada pesan.</p>
                ) : thread.map((message) => {
                  const fromCustomer = message.sender_id === message.customer_id;
                  return (
                    <div key={message.id} className={`flex ${fromCustomer ? "justify-start" : "justify-end"}`}>
                      <div className={`max-w-[88%] rounded-lg border px-3 py-2.5 sm:max-w-[75%] ${fromCustomer ? "bg-muted/50" : "border-primary/20 bg-primary/5"}`}>
                        <div className="mb-1 flex items-center justify-between gap-5 text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">{fromCustomer ? "Pelanggan" : "Admin"}</span>
                          <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</time>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={sendReply} className="flex flex-col gap-3 border-t bg-muted/20 p-4 sm:flex-row sm:items-end md:px-5">
                <Textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Tulis balasan…"
                  rows={3}
                  maxLength={5000}
                  aria-label="Isi balasan"
                  disabled={!adminId || threadLoading || sending}
                  className="min-h-20 resize-y bg-background"
                />
                <Button type="submit" disabled={!adminId || !draft.trim() || threadLoading || sending} className="gap-2 sm:mb-0.5">
                  <Send className="h-4 w-4" /> {sending ? "Mengirim…" : "Balas"}
                </Button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground">
                <MessageCircle className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-semibold">Pilih percakapan</h2>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">Pilih pesan di kotak masuk untuk membaca dan membalas pelanggan.</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}