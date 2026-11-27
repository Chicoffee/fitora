-- Safe baseline categories. Auth identities and shop catalog are seeded separately.
insert into public.categories(category_id, category_name, description) values
('10000000-0000-4000-8000-000000000001', 'Dresses', 'Dresses and gowns for debuts, weddings and formal events.'),
('10000000-0000-4000-8000-000000000002', 'Suits', 'Formal suits and tuxedos for special occasions.'),
('10000000-0000-4000-8000-000000000003', 'Traditional Wear', 'Barong and Filipiniana occasion wear.')
on conflict (category_id) do nothing;
