DROP POLICY "Customers can send their own support messages" ON public.support_messages;
DROP POLICY "Admins can reply to support messages" ON public.support_messages;
CREATE POLICY "Customers and admins can send support messages"
  ON public.support_messages FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = sender_id
    AND (
      (
        (select auth.uid()) = customer_id
        AND NOT (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      )
      OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    )
  );