-- ConvoWins part 6: the product is now called ConvoWins.
-- Only names people read change. The Edge Function, its URL (/functions/v1/whatswins/...), the scheduler job
-- and every table keep their names, so Meta, Razorpay and store webhooks keep working.

update public.integrations set description = replace(description, 'WhatsWins', 'ConvoWins') where description like '%WhatsWins%';

-- new workspaces get the new wording
create or replace function public.create_organization(org_name text)
returns public.organizations language plpgsql security definer set search_path = '' as $$
declare o public.organizations; u auth.users;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then raise exception 'Not signed in'; end if;
  insert into public.organizations (name) values (org_name) returning * into o;
  insert into public.org_members (org_id, user_id, role) values (o.id, u.id, 'owner');
  insert into public.team_members (org_id, user_id, name, email, role, status)
    values (o.id, u.id, coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)), u.email, 'owner', 'active');
  insert into public.integrations (org_id, key, name, category, description) values
    (o.id, 'shopify', 'Shopify', 'ecommerce', 'Orders, abandoned carts and product sync.'),
    (o.id, 'woocommerce', 'WooCommerce', 'ecommerce', 'Order and shipping messages for WordPress stores.'),
    (o.id, 'google_sheets', 'Google Sheets', 'productivity', 'Add contacts and form answers as rows.'),
    (o.id, 'razorpay', 'Razorpay', 'payments', 'Create payment links in chat and mark orders paid.'),
    (o.id, 'zoho_crm', 'Zoho CRM', 'crm', 'Send contacts and stage changes to Zoho as Leads.'),
    (o.id, 'hubspot', 'HubSpot', 'crm', 'Sync contacts and their stages to HubSpot.'),
    (o.id, 'indiamart', 'IndiaMART', 'marketplace', 'Pull buyer enquiries in and reply on WhatsApp in seconds.'),
    (o.id, 'tradeindia', 'TradeIndia', 'marketplace', 'Import TradeIndia leads with source tagging.'),
    (o.id, 'justdial', 'Justdial', 'marketplace', 'Route Justdial leads to the team inbox.'),
    (o.id, 'zapier', 'Zapier', 'automation', 'Send leads in and messages out with the ConvoWins API.'),
    (o.id, 'pabbly', 'Pabbly Connect', 'automation', 'Low-cost workflows between your apps.'),
    (o.id, 'meta_capi', 'Meta Conversions API', 'ads', 'Send purchase and lead events back to Meta.'),
    (o.id, 'instagram', 'Instagram', 'ads', 'Reply to Instagram DMs from the same inbox.');
  insert into public.quick_replies (org_id, shortcut, text) values
    (o.id, '/hours', 'We are open Monday to Saturday, 10 am to 8 pm.'),
    (o.id, '/thanks', 'Thank you for reaching out! Is there anything else I can help with?');
  return o;
end $$;
revoke execute on function public.create_organization(text) from public, anon;
grant execute on function public.create_organization(text) to authenticated;
