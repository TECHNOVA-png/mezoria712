import { supabase } from '../config/supabase';

type ActivityAction = 'product_created' | 'product_updated' | 'inventory_adjusted' | 'variant_inventory_adjusted' | 'order_updated' | 'payment_reviewed' | 'refund_reviewed';
type ActivityEntity = 'product' | 'inventory' | 'order' | 'payment' | 'refund';

export async function recordAdminActivity(input: {
  action: ActivityAction;
  entityType: ActivityEntity;
  entityId: string;
  summary: string;
  details?: Record<string, unknown>;
}) {
  if (!supabase) return;
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return;
    const { error } = await supabase.from('admin_activity_log').insert({
      actor_user_id: user.id,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId,
      summary: input.summary.slice(0, 240),
      details: input.details || {},
    });
    if (error) console.warn('Admin action completed, but its audit entry could not be saved.', error);
  } catch (error) {
    console.warn('Admin action completed, but its audit entry could not be saved.', error);
  }
}
