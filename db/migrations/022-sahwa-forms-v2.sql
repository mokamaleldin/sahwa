-- Sahwa Forms v2: public and internal forms, templates, lifecycle status,
-- open/close dates, response viewers, rate limiting, and the public volunteer form.
-- Additive and re-runnable. Statements must not contain semicolons.

ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS form_type text NOT NULL DEFAULT 'internal' CHECK (form_type IN ('public', 'internal'));
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed', 'archived'));
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS logo_url varchar(500) NOT NULL DEFAULT '';
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS success_message varchar(600) NOT NULL DEFAULT 'تم استلام ردك بنجاح، شكرًا لمشاركتك.';
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS opens_at timestamptz;
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS closes_at timestamptz;
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS is_template boolean NOT NULL DEFAULT false;
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS template_category varchar(64) NOT NULL DEFAULT '';
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS response_viewers jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS privacy_notice varchar(600) NOT NULL DEFAULT '';
ALTER TABLE sahwa_form_definitions ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

UPDATE sahwa_form_definitions SET status = 'archived' WHERE archived_at IS NOT NULL AND status <> 'archived';
UPDATE sahwa_form_definitions SET status = 'published' WHERE active = true AND archived_at IS NULL AND status = 'draft';

ALTER TABLE sahwa_form_submissions ADD COLUMN IF NOT EXISTS application_status text CHECK (application_status IS NULL OR application_status IN ('new', 'reviewing', 'contacted', 'accepted', 'declined'));
ALTER TABLE sahwa_form_submissions ADD COLUMN IF NOT EXISTS submitter_ip_hash varchar(64);
ALTER TABLE sahwa_form_submissions ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS sahwa_form_submissions_public_rate_idx ON sahwa_form_submissions(form_id, submitter_ip_hash, created_at DESC) WHERE is_public = true;

INSERT INTO sahwa_form_definitions(
  id, slug, title, description, form_type, status, active, confidential, sort_order,
  privacy_notice, success_message, fields, routing, audience
) VALUES (
  '6f0e5d4a-1b1a-4c55-9a51-0a0000000010',
  'volunteer',
  'فرصة للتطوع في صحوة',
  'نرحب بانضمامك إلى أسرة صحوة الطلابية. عبّئ البيانات التالية وسيتواصل معك فريق التوسع أو فرع جامعتك.',
  'public',
  'published',
  true,
  false,
  5,
  'تُجمع هذه البيانات الشخصية لغرض التواصل معك وتنسيق مشاركتك التطوعية في صحوة فقط، ولا تُشارك مع أي جهة خارجية.',
  'شكرًا لتسجيلك في صحوة! تم استلام طلب التطوع بنجاح، وسيتواصل معك الفريق المختص قريبًا إن شاء الله.',
  '[
    {"id":"full_name","label":"الاسم الثلاثي","type":"short_text","required":true,"description":""},
    {"id":"phone","label":"رقم الهاتف (واتساب مع رمز الدولة)","type":"phone","required":true,"description":"مثال: +90 5XX XXX XX XX"},
    {"id":"birth_date","label":"تاريخ الميلاد","type":"date","required":true,"description":""},
    {"id":"gender","label":"النوع","type":"select","required":true,"options":["شاب","طالبة"],"description":""},
    {"id":"university","label":"الجامعة أو الجهة التعليمية","type":"dropdown","required":true,"dynamicSource":"universities","options":["أخرى / غير مدرجة"],"description":""},
    {"id":"other_university","label":"اسم الجامعة أو الجهة (إذا اخترت أخرى)","type":"short_text","required":false,"description":""},
    {"id":"major","label":"التخصص الدراسي","type":"short_text","required":true,"description":""},
    {"id":"study_year","label":"السنة الدراسية","type":"dropdown","required":true,"options":["السنة التحضيرية","السنة الأولى","السنة الثانية","السنة الثالثة","السنة الرابعة","السنة الخامسة","السنة السادسة","دراسات عليا / ماجستير أو دكتوراه","متخرج"],"description":""},
    {"id":"branch","label":"فرع صحوة المراد التطوع فيه","type":"dropdown","required":true,"dynamicSource":"branches","options":["مركزي / عام"],"description":""}
  ]'::jsonb,
  '{"by":"fixed","role":"expansion-lead","version":2}'::jsonb,
  '{"sectors":["youth","women"],"scope":"all","roles":[],"people":[]}'::jsonb
)
ON CONFLICT (slug) DO NOTHING
