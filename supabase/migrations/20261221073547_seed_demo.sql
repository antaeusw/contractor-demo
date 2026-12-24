-- Step 2: sample data for the demo contractor. Run after 003.
-- All people, companies and prices are made up. Running it twice is refused.
do $$
declare
  demo uuid;
  supplier uuid;
begin
  select id into strict demo from public.contractors where slug = 'reformas-demo';

  if exists (select from public.service_templates where contractor_id = demo) then
    raise exception 'The sample data is already there. Nothing was changed.';
  end if;

  -- Prices only: the name, logo and colours chosen in /settings stay as they are.
  update public.contractors
  set hourly_rate = 45,
      ohp_percent = 25,
      materials_handling_percent = 15,
      default_iva_percent = 21
  where id = demo;

  insert into public.service_templates
    (contractor_id, name, trade, setup_cleanup_hours, labour_hours_per_unit, unit,
     protection_level, needs_drawing, clarifying_questions)
  values
    (demo,
     '{"es": "Instalar enchufes", "en": "Fit sockets", "de": "Steckdosen installieren", "sv": "Installera eluttag", "fi": "Pistorasioiden asennus", "fr": "Installer des prises électriques"}',
     'electricidad', 1, 0.8333, 'ud', 'standard', false, -- 3 sockets = 2.5 hours
     array['¿Cuántos enchufes necesitas y en qué habitaciones?',
           '¿Los enchufes son nuevos o sustituyen a otros existentes?',
           '¿De qué material son las paredes (ladrillo, hormigón o pladur)?',
           '¿Puedes enviar una foto del cuadro eléctrico y de cada ubicación?']),
    (demo,
     '{"es": "Pintar una habitación", "en": "Paint a room", "de": "Zimmer streichen", "sv": "Måla ett rum", "fi": "Huoneen maalaus", "fr": "Peindre une pièce"}',
     'pintura', 2, 0.15, 'm2', 'full', false,
     array['¿Qué medidas tiene la habitación (largo, ancho y alto)?',
           '¿Quieres pintar también el techo, las puertas o los rodapiés?',
           '¿Hay grietas, humedad o gotelé en las paredes?',
           '¿La habitación está amueblada?']),
    (demo,
     '{"es": "Instalar aire acondicionado split", "en": "Install a split AC unit", "de": "Split-Klimaanlage installieren", "sv": "Installera split-luftkonditionering", "fi": "Split-ilmastointilaitteen asennus", "fr": "Installer un climatiseur split"}',
     'climatización', 1.5, 6, 'ud', 'standard', true,
     array['¿Qué superficie tiene la habitación?',
           '¿Dónde irían la unidad interior y la exterior?',
           '¿Tienes ya el equipo o quieres que lo suministremos?',
           '¿La comunidad de propietarios permite instalar la unidad exterior?']);

  insert into public.suppliers
    (contractor_id, name, trade, contact, account_number, discount_percent)
  values
    (demo, 'Suministros Ejemplo', 'general', 'pedidos@suministros.example', 'DEMO-001', 10)
  returning id into supplier;

  -- The first four make up the 3-socket test quote:
  -- 3 x 7.50 + 3 x 0.90 + 15 x 1.20 + 15 x 0.32 = 48.00
  insert into public.price_book_items (contractor_id, supplier_id, name, unit, unit_price)
  values
    (demo, supplier, 'Enchufe schuko con marco', 'ud', 7.50),
    (demo, supplier, 'Caja de empotrar', 'ud', 0.90),
    (demo, supplier, 'Cable 3 x 2,5 mm2', 'm', 1.20),
    (demo, supplier, 'Tubo corrugado 20 mm', 'm', 0.32),
    (demo, supplier, 'Pintura plástica blanca interior 15 l', 'ud', 54.90),
    (demo, supplier, 'Imprimación selladora 4 l', 'ud', 22.50),
    (demo, supplier, 'Plástico y cinta de protección', 'ud', 8.40),
    (demo, supplier, 'Equipo split inverter 3,5 kW', 'ud', 489.00),
    (demo, supplier, 'Tubería de cobre aislada para split', 'm', 14.50),
    (demo, supplier, 'Soporte para unidad exterior', 'ud', 18.90);

  insert into public.customers
    (contractor_id, name, phone, email, language, type,
     second_approver_name, second_approver_email, consent_at)
  values
    (demo, 'Anna Beispiel', '+49 30 23125 001', 'anna@example.com', 'de', 'homeowner',
     null, null, now()),
    (demo, 'Carmen Ejemplo', '+34 600 000 000', 'carmen@example.com', 'es', 'property_manager',
     'Luis Ejemplo (presidente de la comunidad)', 'luis@example.com', now());
end $$;

-- Shows what is now in the database: expect 3, 1, 10 and 2.
select
  (select count(*) from public.service_templates) as services,
  (select count(*) from public.suppliers) as suppliers,
  (select count(*) from public.price_book_items) as price_book_items,
  (select count(*) from public.customers) as customers;
