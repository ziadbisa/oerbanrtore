import { supabase } from '../../lib/supabase';
import type {
  BuyerProfile,
  CartItem,
  GarmentSize,
  SavedAddress,
  UserProfile,
} from '../../types';

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    email: data.email,
    role: data.role,
    isOwner: Boolean(data.is_owner),
    customerName: data.customer_name || undefined,
    phone: data.phone || undefined,
    address: data.address || undefined,
    province: data.province || undefined,
    city: data.city || undefined,
    district: data.district || undefined,
    postalCode: data.postal_code || undefined,
    notes: data.notes || undefined,
  };
}

export async function saveUserBuyerProfile(
  userId: string,
  profile: BuyerProfile
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('profiles')
    .update({
      customer_name: profile.customerName,
      phone: profile.phone,
      address: profile.address,
      province: profile.province,
      city: profile.city,
      district: profile.district,
      postal_code: profile.postalCode,
      notes: profile.notes || null,
    })
    .eq('id', userId);

  if (error) throw error;
}

export async function fetchUserCart(userId: string): Promise<CartItem[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cart_items')
    .select('product_id, size, selected_color, quantity, selected')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error || !data) return [];

  return data.map((row) => ({
    productId: row.product_id,
    size: row.size as GarmentSize,
    selectedColor: row.selected_color || undefined,
    quantity: row.quantity,
    selected: row.selected,
  }));
}

export async function upsertCartItemDb(userId: string, item: CartItem): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('cart_items').upsert(
    {
      user_id: userId,
      product_id: item.productId,
      size: item.size,
      selected_color: item.selectedColor || '',
      quantity: item.quantity,
      selected: item.selected,
    },
    { onConflict: 'user_id,product_id,size,selected_color' }
  );
  if (error) throw error;
}

export async function removeCartItemDb(
  userId: string,
  productId: string,
  size: GarmentSize,
  selectedColor?: string
): Promise<void> {
  if (!supabase) return;
  let query = supabase
    .from('cart_items')
    .delete()
    .eq('user_id', userId)
    .eq('product_id', productId)
    .eq('size', size);

  if (selectedColor !== undefined) {
    query = query.eq('selected_color', selectedColor);
  }
  const { error } = await query;
  if (error) throw error;
}

export async function setAllCartSelectedDb(userId: string, selected: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('cart_items')
    .update({ selected })
    .eq('user_id', userId);
  if (error) throw error;
}

export async function clearUserCartDb(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('cart_items').delete().eq('user_id', userId);
}

export async function fetchUserWishlists(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('wishlists')
    .select('product_id')
    .eq('user_id', userId);
  if (error || !data) return [];
  return data.map((r) => r.product_id);
}

export async function toggleWishlistDb(
  userId: string,
  productId: string,
  add: boolean
): Promise<void> {
  if (!supabase) return;
  if (add) {
    await supabase
      .from('wishlists')
      .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id' });
  } else {
    await supabase
      .from('wishlists')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);
  }
}

export async function fetchUserRestockAlerts(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('restock_alerts')
    .select('product_id')
    .eq('user_id', userId);
  if (error || !data) return [];
  return data.map((r) => r.product_id);
}

export async function toggleRestockAlertDb(
  userId: string,
  productId: string,
  add: boolean
): Promise<void> {
  if (!supabase) return;
  if (add) {
    await supabase
      .from('restock_alerts')
      .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id' });
  } else {
    await supabase
      .from('restock_alerts')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);
  }
}

interface DbUserAddressRow {
  id: string;
  label: string;
  customer_name: string;
  phone: string;
  email: string | null;
  address: string;
  province: string;
  city: string;
  district: string;
  postal_code: string;
  notes: string | null;
  is_default: boolean;
}

function mapDbUserAddress(row: DbUserAddressRow): SavedAddress {
  return {
    id: row.id,
    label: row.label || 'Alamat Utama',
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email || undefined,
    address: row.address,
    province: row.province,
    city: row.city,
    district: row.district,
    postalCode: row.postal_code,
    notes: row.notes || undefined,
    isDefault: Boolean(row.is_default),
  };
}

export async function fetchUserAddresses(userId: string): Promise<SavedAddress[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_addresses')
    .select('*')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  if (error || !data) return null;
  return (data as DbUserAddressRow[]).map(mapDbUserAddress);
}

export async function upsertUserAddressDb(
  userId: string,
  addr: SavedAddress
): Promise<SavedAddress | null> {
  if (!supabase) return null;
  if (addr.isDefault) {
    await supabase
      .from('user_addresses')
      .update({ is_default: false })
      .eq('user_id', userId);
  }

  const { data, error } = await supabase
    .from('user_addresses')
    .upsert({
      id: addr.id,
      user_id: userId,
      label: addr.label,
      customer_name: addr.customerName,
      phone: addr.phone,
      email: addr.email || null,
      address: addr.address,
      province: addr.province,
      city: addr.city,
      district: addr.district,
      postal_code: addr.postalCode,
      notes: addr.notes || null,
      is_default: addr.isDefault,
    })
    .select('*')
    .maybeSingle();

  if (error || !data) return null;
  return mapDbUserAddress(data as DbUserAddressRow);
}

export async function deleteUserAddressDb(userId: string, addressId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('user_addresses').delete().eq('user_id', userId).eq('id', addressId);
}

export async function setDefaultUserAddressDb(userId: string, addressId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('user_addresses').update({ is_default: false }).eq('user_id', userId);
  await supabase
    .from('user_addresses')
    .update({ is_default: true })
    .eq('user_id', userId)
    .eq('id', addressId);
}
