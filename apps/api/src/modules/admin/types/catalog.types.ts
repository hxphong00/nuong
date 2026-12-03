export interface CatalogProduct {
  name: string;
  category: string;
  description: string;
  price: number;
  available: boolean;
}

export interface VoucherCampaign {
  code: string;
  discount: number;
  minimum: number;
  max_uses: number;
  active: boolean;
}
