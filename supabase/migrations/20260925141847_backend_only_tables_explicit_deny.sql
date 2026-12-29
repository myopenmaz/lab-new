CREATE POLICY admin_users_backend_only ON public.admin_users FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY admin_sessions_backend_only ON public.admin_sessions FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY activity_logs_backend_only ON public.activity_logs FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY app_settings_backend_only ON public.app_settings FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY member_presence_backend_only ON public.member_presence FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY security_rate_limits_backend_only ON public.security_rate_limits FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY student_activity_logs_backend_only ON public.student_activity_logs FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY student_presence_backend_only ON public.student_presence FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
