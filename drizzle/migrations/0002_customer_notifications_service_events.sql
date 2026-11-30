ALTER TABLE public.profiles
ADD COLUMN promotions_opt_in boolean NOT NULL DEFAULT false;

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id),
  category text NOT NULL CHECK (category IN ('messages', 'orders', 'payments', 'refunds', 'promotions')),
  title text NOT NULL,
  body text NOT NULL,
  target_url text,
  read_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE (read_at) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Recipients and admins can view notifications"
ON public.notifications
FOR SELECT
TO authenticated
USING (
  recipient_id = (select auth.uid())
  OR (
    category = 'promotions'
    AND (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  )
);

CREATE POLICY "Recipients can mark notifications as read"
ON public.notifications
FOR UPDATE
TO authenticated
USING (recipient_id = (select auth.uid()))
WITH CHECK (recipient_id = (select auth.uid()) AND read_at IS NOT NULL);

CREATE INDEX notifications_recipient_created_idx
ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX notifications_recipient_unread_idx
ON public.notifications (recipient_id)
WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION public.insert_customer_notification(
  p_recipient_id uuid,
  p_category text,
  p_title text,
  p_body text,
  p_target_url text
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  INSERT INTO public.notifications (recipient_id, category, title, body, target_url)
  VALUES (p_recipient_id, p_category, p_title, p_body, p_target_url);
$function$;

CREATE OR REPLACE FUNCTION public.notify_admin_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.sender_id <> NEW.customer_id
     AND (select public.has_role(NEW.sender_id, 'admin'::public.app_role)) THEN
    PERFORM public.insert_customer_notification(
      NEW.customer_id,
      'messages',
      'Balasan baru dari admin',
      left(NEW.body, 500),
      '/messages'
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  status_label text;
BEGIN
  status_label := CASE NEW.status::text
    WHEN 'pending' THEN 'menunggu diproses'
    WHEN 'processing' THEN 'sedang diproses'
    WHEN 'shipped' THEN 'dalam pengiriman'
    WHEN 'ready' THEN 'siap diambil'
    WHEN 'completed' THEN 'selesai'
    WHEN 'cancelled' THEN 'dibatalkan'
    ELSE NEW.status::text
  END;

  PERFORM public.insert_customer_notification(
    NEW.user_id,
    'orders',
    'Status pesanan berubah',
    'Pesanan #' || left(NEW.id::text, 8) || ' ' || status_label || '.',
    '/orders/' || NEW.id::text
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_payment_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  status_label text;
BEGIN
  status_label := CASE NEW.status::text
    WHEN 'awaiting_payment' THEN 'menunggu pembayaran'
    WHEN 'awaiting_verification' THEN 'menunggu verifikasi'
    WHEN 'verified' THEN 'telah diverifikasi'
    WHEN 'rejected' THEN 'ditolak'
    WHEN 'expired' THEN 'kedaluwarsa'
    ELSE NEW.status::text
  END;

  PERFORM public.insert_customer_notification(
    NEW.user_id,
    'payments',
    'Status pembayaran diperbarui',
    'Pembayaran pesanan #' || left(NEW.order_id::text, 8) || ' ' || status_label || '.',
    '/payment/' || NEW.order_id::text
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_refund_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  status_label text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  status_label := CASE NEW.status::text
    WHEN 'pending' THEN 'menunggu diproses'
    WHEN 'processing' THEN 'sedang diproses'
    WHEN 'refunded' THEN 'telah dikembalikan'
    WHEN 'rejected' THEN 'ditolak'
    ELSE NEW.status::text
  END;

  PERFORM public.insert_customer_notification(
    NEW.user_id,
    'refunds',
    'Status refund diperbarui',
    'Refund pesanan #' || left(NEW.order_id::text, 8) || ' ' || status_label || '.',
    '/orders/' || NEW.order_id::text
  );
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.insert_customer_notification(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_admin_reply() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_order_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_payment_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_refund_status_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_customer_notification(uuid, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.notify_admin_reply() TO service_role;
GRANT EXECUTE ON FUNCTION public.notify_order_status_change() TO service_role;
GRANT EXECUTE ON FUNCTION public.notify_payment_status_change() TO service_role;
GRANT EXECUTE ON FUNCTION public.notify_refund_status_change() TO service_role;

CREATE TRIGGER trg_notify_admin_reply
AFTER INSERT ON public.support_messages
FOR EACH ROW
EXECUTE FUNCTION public.notify_admin_reply();

CREATE TRIGGER trg_notify_order_status_change
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.notify_order_status_change();

CREATE TRIGGER trg_notify_payment_status_change
AFTER UPDATE OF status ON public.payments
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.notify_payment_status_change();

CREATE TRIGGER trg_notify_refund_status_change
AFTER INSERT OR UPDATE ON public.refunds
FOR EACH ROW
EXECUTE FUNCTION public.notify_refund_status_change();