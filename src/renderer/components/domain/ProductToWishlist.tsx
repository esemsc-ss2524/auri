import { useMemo } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar, EditableField } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from './auriActionFallback';

export interface ProductToWishlistProps {
  name: string;
  brand?: string;
  price: {
    amount: number;
    currency: string;
    originalPrice?: number;
  };
  rating?: number;
  reviews?: number;
  availability?: 'in-stock' | 'out-of-stock' | 'limited';
  merchant?: string;
  productUrl?: string;
  features?: string[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function ProductToWishlist({
  name: initialName,
  brand: initialBrand,
  price: initialPrice,
  merchant: initialMerchant,
  productUrl: initialProductUrl,
  features: initialFeatures,
  onAction,
}: ProductToWishlistProps) {
  const [name = initialName, setName] = useTamboComponentState<string>('name', initialName, initialName);
  const [brand = initialBrand || '', setBrand] = useTamboComponentState<string>(
    'brand',
    initialBrand || '',
    initialBrand || '',
  );
  const [merchant = initialMerchant || '', setMerchant] = useTamboComponentState<string>(
    'merchant',
    initialMerchant || '',
    initialMerchant || '',
  );
  const [productUrl = initialProductUrl || '', setProductUrl] = useTamboComponentState<string>(
    'productUrl',
    initialProductUrl || '',
    initialProductUrl || '',
  );
  const [features = initialFeatures || []] = useTamboComponentState<string[]>(
    'features',
    initialFeatures || [],
    initialFeatures || [],
  );

  const safePriceAmount = typeof initialPrice?.amount === 'number' && Number.isFinite(initialPrice.amount)
    ? initialPrice.amount
    : 0;
  const currency = typeof initialPrice?.currency === 'string' && initialPrice.currency.trim()
    ? initialPrice.currency.trim()
    : 'USD';
  const [priceAmount = String(safePriceAmount), setPriceAmount] = useTamboComponentState<string>(
    'priceAmount',
    String(safePriceAmount),
    String(safePriceAmount),
  );
  const [priceCurrency = currency, setPriceCurrency] = useTamboComponentState<string>(
    'priceCurrency',
    currency,
    currency,
  );

  const actions: Action[] = [
    { id: 'wishlist:add', label: 'Add to Wishlist', type: 'primary' },
    { id: 'search', label: 'Search', type: 'secondary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const payloads = useMemo(() => {
    const amount = Number(priceAmount);
    const normalizedAmount = Number.isFinite(amount) ? amount : safePriceAmount;

    return {
      wishlist: {
        name: name.trim(),
        brand: brand.trim() || undefined,
        merchant: merchant.trim() || undefined,
        productUrl: productUrl.trim() || undefined,
        price: {
          amount: normalizedAmount,
          currency: priceCurrency.trim() || 'USD',
        },
        features,
      },
      search: {
        text: [name.trim(), brand.trim()].filter(Boolean).join(' '),
      },
    };
  }, [brand, features, merchant, name, priceAmount, priceCurrency, productUrl, safePriceAmount]);

  const handleAction = (actionId: string) => {
    const payload = actionId === 'wishlist:add'
      ? payloads.wishlist
      : actionId === 'search'
        ? payloads.search
        : undefined;

    if (!onAction) {
      runAuriActionFallback(actionId, payload);
      return;
    }

    if (payload) {
      onAction(actionId, payload);
      return;
    }

    onAction(actionId);
  };

  return (
    <div className="domain-component product-to-wishlist">
      <header className="component-header">
        <span className="type-icon">P</span>
        <div className="type-info">
          <h2>Product</h2>
          <span className="hint">Save it to your wishlist</span>
        </div>
      </header>

      <div className="component-body">
        <EditableField
          value={name}
          onChange={setName}
          placeholder="Product name"
          className="field-title"
        />

        <div className="field-grid">
          <EditableField
            value={brand}
            onChange={setBrand}
            label="Brand"
            placeholder="Add brand"
          />
          <EditableField
            value={merchant}
            onChange={setMerchant}
            label="Merchant"
            placeholder="Add merchant"
          />
        </div>

        <div className="field-grid">
          <EditableField
            value={priceAmount}
            onChange={setPriceAmount}
            label="Price"
            placeholder="0"
          />
          <EditableField
            value={priceCurrency}
            onChange={setPriceCurrency}
            label="Currency"
            placeholder="USD"
          />
        </div>

        <EditableField
          value={productUrl}
          onChange={setProductUrl}
          label="URL"
          placeholder="Add URL"
        />

        {features.length > 0 && (
          <div className="product-section">
            <h4>Features</h4>
            <ul className="recipe-list">
              {features.slice(0, 6).map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
              {features.length > 6 && (
                <li className="more-items">+{features.length - 6} more</li>
              )}
            </ul>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
