CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id),
  sender_id uuid NOT NULL REFERENCES public.profiles(id),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
  read_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.support_messages TO authenticated;
GRANT UPDATE (read_at) ON public.support_messages TO authenticated;
GRANT ALL ON public.support_messages TO service_role;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers and admins can view support messages"
  ON public.support_messages FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = customer_id
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );
CREATE POLICY "Customers can send their own support messages"
  ON public.support_messages FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = customer_id
    AND (select auth.uid()) = sender_id
    AND NOT (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );
CREATE POLICY "Admins can reply to support messages"
  ON public.support_messages FOR INSERT TO authenticated
  WITH CHECK (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    AND (select auth.uid()) = sender_id
  );
CREATE POLICY "Customers and admins can mark support messages read"
  ON public.support_messages FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) = customer_id
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  )
  WITH CHECK (
    (select auth.uid()) = customer_id
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );
CREATE INDEX support_messages_customer_created_at_idx
  ON public.support_messages (customer_id, created_at DESC);
CREATE INDEX support_messages_sender_id_idx
  ON public.support_messages (sender_id);