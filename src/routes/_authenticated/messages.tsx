import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { MessageCircle, Send, ShieldCheck } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/messages")({
  component: CustomerMessagesPage,
  head: () => ({
    meta: [
      { title: "Pesan Admin — Aneka Ban Cikupa" },
      { name: "description", content: "Kirim pertanyaan dan baca balasan dari tim Aneka Ban Cikupa." },
      { property: "og:title", content: "Pesan Admin — Aneka Ban Cikupa" },
      { property: "og:description", content: "Hubungi tim Aneka Ban Cikupa melalui pesan akun Anda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type SupportMessage = Database["public"]["Tables"]["support_messages"]["Row"];

function CustomerMessagesPage() {
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  async function loadMessages() {
    setLoading(true);
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData.user;
    if (userError || !user) {
      setLoading(false);
      toast.error("Silakan masuk kembali untuk membuka pesan.");
      return;
    }

    setCustomerId(user.id);
    const { data, error } = await supabase
      .from("support_messages")
      .select("id, customer_id, sender_id, body, read_at, created_at")
      .eq("customer_id", user.id)
      .order("created_at", { ascending: true })
      .limit(200);

    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }

    const rows = data ?? [];
    const unreadIds = rows
      .filter((message) => message.sender_id !== user.id && message.read_at === null)
      .map((message) => message.id);
    const readAt = new Date().toISOString();

    if (unreadIds.length > 0) {
      const { error: readError } = await supabase
        .from("support_messages")
        .update({ read_at: readAt })
        .in("id", unreadIds);
      if (readError) toast.error("Pesan terbuka, tetapi status baca belum tersimpan.");
    }

    const unreadSet = new Set(unreadIds);
    setMessages(rows.map((message) => unreadSet.has(message.id) ? { ...message, read_at: readAt } : message));
    setLoading(false);
  }

  useEffect(() => {
    void loadMessages();
  }, []);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!customerId || !body || sending) return;

    setSending(true);
    const { data, error } = await supabase
      .from("support_messages")
      .insert({ customer_id: customerId, sender_id: customerId, body })
      .select("id, customer_id, sender_id, body, read_at, created_at")
      .single();

    if (error) {
      toast.error(error.message);
    } else {
      setMessages((current) => [...current, data]);
      setDraft("");
    }
    setSending(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 pb-12 pt-24 md:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 text-sm font-medium text-primary">
              <ShieldCheck className="h-4 w-4" /> Layanan pelanggan
            </div>
            <h1 className="text-3xl font-bold">Pesan Admin</h1>
            <p className="mt-2 text-sm text-muted-foreground">Tanyakan kebutuhan Anda langsung kepada tim Aneka Ban Cikupa.</p>
          </div>
          <Button variant="outline" onClick={() => void loadMessages()} disabled={loading} className="gap-2">
            <MessageCircle className="h-4 w-4" /> Muat ulang
          </Button>
        </div>

        <Card className="mt-6 overflow-hidden">
          <div className="flex items-center gap-3 border-b px-4 py-3 md:px-6">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold">Aneka Ban Cikupa</div>
              <div className="text-xs text-muted-foreground">Percakapan pribadi dengan admin</div>
            </div>
          </div>

          <div className="flex h-[min(56vh,520px)] min-h-[300px] flex-col gap-3 overflow-y-auto p-4 md:p-6" aria-live="polite">
            {loading ? (
              <p className="m-auto text-sm text-muted-foreground">Memuat pesan…</p>
            ) : messages.length === 0 ? (
              <div className="m-auto max-w-sm text-center">
                <MessageCircle className="mx-auto h-9 w-9 text-muted-foreground/60" />
                <p className="mt-3 font-semibold">Belum ada pesan</p>
                <p className="mt-1 text-sm text-muted-foreground">Kirim pertanyaan pertama Anda kepada admin.</p>
              </div>
            ) : (
              messages.map((message) => {
                const isCustomer = message.sender_id === customerId;
                return (
                  <div key={message.id} className={`flex ${isCustomer ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[88%] rounded-lg border px-3 py-2.5 sm:max-w-[75%] ${isCustomer ? "border-primary/20 bg-primary/5" : "bg-muted/50"}`}>
                      <div className="mb-1 flex items-center justify-between gap-5 text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground">{isCustomer ? "Anda" : "Admin Aneka Ban"}</span>
                        <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</time>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={sendMessage} className="flex flex-col gap-3 border-t bg-muted/20 p-4 sm:flex-row sm:items-end md:px-6">
            <Textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Tulis pertanyaan Anda…"
              rows={3}
              maxLength={5000}
              aria-label="Isi pesan"
              disabled={!customerId || sending || loading}
              className="min-h-20 resize-y bg-background"
            />
            <Button type="submit" disabled={!customerId || !draft.trim() || sending || loading} className="gap-2 sm:mb-0.5">
              <Send className="h-4 w-4" /> {sending ? "Mengirim…" : "Kirim pesan"}
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}