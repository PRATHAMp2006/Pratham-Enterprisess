import { supabase } from '../lib/supabase';

export interface Product {
  id: string;
  type: string;
  name: string;
  description?: string | null;
  price: number;
  stock: number;
  is_active: boolean;
  image_url?: string | null;
  created_at: string;
}

export interface ServiceCatalogItem {
  id: string;
  title: string;
  category: string;
  description?: string | null;
  base_price: number;
  estimated_hours: number;
  is_active: boolean;
  created_at: string;
}

export const catalogService = {
  // Products
  async getProducts(): Promise<Product[]> {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as Product[];
  },

  async createProduct(payload: Omit<Product, 'id' | 'created_at'>): Promise<Product> {
    const { data, error } = await supabase
      .from('products')
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    return data as Product;
  },

  async updateProduct(id: string, payload: Partial<Product>): Promise<Product> {
    const { data, error } = await supabase
      .from('products')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as Product;
  },

  async deleteProduct(id: string): Promise<void> {
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },

  // Service Catalog
  async getServiceCatalog(): Promise<ServiceCatalogItem[]> {
    const { data, error } = await supabase
      .from('service_catalog')
      .select('*')
      .order('category', { ascending: true });

    if (error) throw error;
    return (data || []) as ServiceCatalogItem[];
  },

  async createServiceItem(payload: Omit<ServiceCatalogItem, 'id' | 'created_at'>): Promise<ServiceCatalogItem> {
    const { data, error } = await supabase
      .from('service_catalog')
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    return data as ServiceCatalogItem;
  },

  async updateServiceItem(id: string, payload: Partial<ServiceCatalogItem>): Promise<ServiceCatalogItem> {
    const { data, error } = await supabase
      .from('service_catalog')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as ServiceCatalogItem;
  },

  async deleteServiceItem(id: string): Promise<void> {
    const { error } = await supabase
      .from('service_catalog')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },
};

