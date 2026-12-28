-- Super Admin flag on accounts, platform customization defaults, and volunteer join date.
-- Additive and re-runnable. Statements must not contain semicolons.

ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false;

INSERT INTO sahwa_settings(key, value)
VALUES (
  'dashboard.sections',
  '[
    {"id":"welcome","title":"رسالة الترحيب","visible":true,"order":1,"audience":"all"},
    {"id":"role","title":"دوري في صحوة","visible":true,"order":2,"audience":"all"},
    {"id":"community","title":"ما يجري في صحوة","visible":true,"order":3,"audience":"all"},
    {"id":"achievements","title":"مسيرة عطائك في صحوة","visible":true,"order":4,"audience":"all"}
  ]'::jsonb
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO sahwa_settings(key, value)
VALUES (
  'public.homeVolunteerForm',
  '{
    "enabled": true,
    "formSlug": "volunteer",
    "eyebrow": "كُنْ جُزْءًا مِنَ الأَثَرِ",
    "title": "فرصة للتطوع في صحوة",
    "description": "انضم إلى فريق صحوة الطلابي وكن شريكًا في صناعة الأثر.",
    "buttonText": "فرصة للتطوع في صحوة",
    "placement": "bottom"
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING
