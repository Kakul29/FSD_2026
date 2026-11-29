import mongoose, { Schema } from 'mongoose';

/**
 * Products stored in MongoDB:
 *  - 'openfoodfacts'   : cached copy of a live Open Food Facts record (refreshed after CACHE_TTL_MS)
 *  - 'user_submitted'  : products added by app users when a barcode wasn't found anywhere
 *
 * `data` holds the product in the same raw shape that formatProductData() accepts.
 */
export type ProductSource = 'openfoodfacts' | 'user_submitted';
export type ProvenanceMethod = 'openfoodfacts' | 'off_name_match' | 'label_photo' | 'ai_web_lookup' | 'manual';

export interface IProvenance {
  method: ProvenanceMethod;
  note?: string;
  sources?: Array<{ title: string; url: string }>;
  matchedBarcode?: string; // when copied from an Open Food Facts product with a different barcode
}

export interface IStoredProduct {
  barcode: string;
  source: ProductSource;
  data: Record<string, any>;
  provenance: IProvenance;
  submittedBy?: { id: string; name: string } | null;
  fetchedAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // refresh Open Food Facts data weekly

const ProductSchema = new Schema(
  {
    barcode: { type: String, required: true, unique: true, index: true },
    source: { type: String, enum: ['openfoodfacts', 'user_submitted'], required: true },
    data: { type: Schema.Types.Mixed, required: true },
    provenance: {
      method: { type: String, required: true },
      note: String,
      sources: [{ title: String, url: String, _id: false }],
      matchedBarcode: String,
    },
    submittedBy: { id: String, name: String },
    fetchedAt: { type: Date, default: Date.now },
    // Lower-cased "name brand" for simple text search of user-submitted products
    searchText: { type: String, index: true },
  },
  { timestamps: true, minimize: false }
);

const ProductModel = mongoose.models.Product || mongoose.model('Product', ProductSchema);

const memory: Map<string, IStoredProduct> = new Map();
const useMongo = () => mongoose.connection.readyState === 1;

const searchTextOf = (data: Record<string, any>) =>
  `${data.product_name || data.name || ''} ${data.brands || data.brand || ''}`.toLowerCase();

function fromDoc(doc: any): IStoredProduct {
  const o = doc.toObject ? doc.toObject() : doc;
  return {
    barcode: o.barcode,
    source: o.source,
    data: o.data,
    provenance: o.provenance,
    submittedBy: o.submittedBy?.id ? o.submittedBy : null,
    fetchedAt: o.fetchedAt,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

export class ProductRepository {
  static async findByBarcode(barcode: string): Promise<IStoredProduct | null> {
    if (useMongo()) {
      const doc = await ProductModel.findOne({ barcode }).lean();
      return doc ? fromDoc(doc) : null;
    }
    return memory.get(barcode) || null;
  }

  static isFresh(p: IStoredProduct): boolean {
    return Date.now() - new Date(p.fetchedAt).getTime() < CACHE_TTL_MS;
  }

  /** Cache an Open Food Facts record (never overwrites a user-submitted product) */
  static async cacheOpenFoodFacts(barcode: string, data: Record<string, any>): Promise<void> {
    const record = {
      barcode,
      source: 'openfoodfacts' as const,
      data,
      provenance: { method: 'openfoodfacts' as const, sources: [{ title: 'Open Food Facts', url: `https://world.openfoodfacts.org/product/${barcode}` }] },
      fetchedAt: new Date(),
      searchText: searchTextOf(data),
    };
    if (useMongo()) {
      await ProductModel.updateOne({ barcode, source: { $ne: 'user_submitted' } }, { $set: record }, { upsert: true }).catch((err: any) => {
        // Duplicate key means a user-submitted product already owns this barcode; leave it alone
        if (err?.code !== 11000) throw err;
      });
      return;
    }
    const existing = memory.get(barcode);
    if (existing?.source === 'user_submitted') return;
    memory.set(barcode, record);
  }

  static async saveUserProduct(input: {
    barcode: string;
    data: Record<string, any>;
    provenance: IProvenance;
    submittedBy?: { id: string; name: string } | null;
  }): Promise<IStoredProduct> {
    const record = {
      barcode: input.barcode,
      source: 'user_submitted' as const,
      data: input.data,
      provenance: input.provenance,
      submittedBy: input.submittedBy || undefined,
      fetchedAt: new Date(),
      searchText: searchTextOf(input.data),
    };
    if (useMongo()) {
      const doc = await ProductModel.findOneAndUpdate({ barcode: input.barcode }, { $set: record }, { new: true, upsert: true });
      return fromDoc(doc);
    }
    const stored: IStoredProduct = { ...record, createdAt: new Date(), updatedAt: new Date() };
    memory.set(input.barcode, stored);
    return stored;
  }

  static async searchUserProducts(query: string, limit = 10): Promise<IStoredProduct[]> {
    const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    if (words.length === 0) return [];
    if (useMongo()) {
      const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const docs = await ProductModel.find({
        source: 'user_submitted',
        $and: escaped.map((w) => ({ searchText: { $regex: w } })),
      })
        .limit(limit)
        .lean();
      return docs.map(fromDoc);
    }
    return [...memory.values()]
      .filter((p) => p.source === 'user_submitted' && words.every((w) => searchTextOf(p.data).includes(w)))
      .slice(0, limit);
  }
}
