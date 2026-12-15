ALTER TABLE sahwa_form_submissions ADD COLUMN IF NOT EXISTS research_notes text NOT NULL DEFAULT '';

INSERT INTO sahwa_form_definitions
  (id, slug, title, description, fields, routing, audience, active, confidential, sort_order)
VALUES (
  '9bf85f3c-5dbb-4e80-b981-166dc3a14c63', 'student-needs', 'احتياجات الطلاب',
  'شارك احتياجًا أو مشكلة لاحظتها بين الطلاب ليبحثها فريق البرامج والبحوث. يظهر اسمك وجامعتك لمسؤول اللجنة. تجنّب ذكر أسماء الآخرين أو تفاصيلهم الشخصية.',
  '[
    {"id":"title","label":"ما الاحتياج أو المشكلة؟","type":"short_text","required":true},
    {"id":"details","label":"ما الذي لاحظته وكيف يؤثر على الطلاب؟","type":"long_text","required":true},
    {"id":"audience","label":"من أكثر الطلاب تأثرًا؟","description":"مثل طلاب السنة الأولى أو الطلاب المغتربين","type":"short_text","required":false},
    {"id":"suggestion","label":"هل تقترح حلًا أو برنامجًا يساعدهم؟","type":"long_text","required":false}
  ]'::jsonb,
  '{"by":"fixed","role":"programs-lead","version":2}'::jsonb,
  '{"sectors":["youth","women"],"scope":"all","roles":[],"people":[]}'::jsonb,
  true, false, 25
) ON CONFLICT (slug) DO NOTHING;
