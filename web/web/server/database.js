import { readFile } from 'node:fs/promises';
import { buildSqlConfig } from './config.js';
import { getSqlDriver } from './local-sql.js';
import { uid, now, today, daysFromNow } from './common.js';

const numericFields = new Set([
  'price', 'old', 'sold', 'quantity', 'cost', 'total', 'subtotal', 'discount', 'shipping',
  'percent', 'cap', 'minimum', 'limit', 'used', 'rating', 'delta', 'count', 'qty',
  'birthday_percent', 'birthday_cap', 'gift_threshold', 'shipping_fee', 'free_shipping',
  'low_stock', 'expiry_days', 'return_days', 'version'
]);
const booleanFields = new Set([
  'active', 'featured', 'gift_only', 'demo', 'gift', 'restocked',
  'gift_enabled', 'birthday_enabled', 'cod_enabled', 'bank_enabled'
]);

const tableColumns = {
  accounts: ['_id', 'email', 'name', 'password_hash', 'role', 'phone', 'address', 'birthday', 'active', 'demo', 'created_at'],
  sessions: ['_id', 'token', 'csrf', 'user_id', 'expires'],
  rate_limits: ['_id', 'count', 'expires'],
  audit: ['_id', 'actor', 'action', 'target', 'created_at'],
  categories: ['_id', 'name', 'sub', 'bg', 'active', 'created_at'],
  brands: ['_id', 'name', 'active', 'created_at'],
  skin_types: ['_id', 'name', 'active', 'created_at'],
  products: ['_id', 'slug', 'name', 'category', 'brand', 'skin_type', 'price', 'old', 'size', 'desc', 'use', 'color', 'bg', 'type', 'label', 'badge', 'featured', 'gift_only', 'sold', 'active', 'demo', 'created_at'],
  reviews: ['_id', 'user_id', 'product_id', 'name', 'rating', 'comment', 'status', 'demo', 'created_at'],
  suppliers: ['_id', 'name', 'phone', 'email', 'address', 'active', 'demo', 'created_at'],
  warehouses: ['_id', 'name', 'address', 'active', 'demo', 'created_at'],
  purchases: ['_id', 'request_id', 'supplier_id', 'supplier_name', 'warehouse_id', 'total', 'actor', 'demo', 'created_at'],
  inventory: ['_id', 'product_id', 'warehouse_id', 'purchase_id', 'name', 'quantity', 'cost', 'expiry', 'batch', 'demo', 'created_at'],
  movements: ['_id', 'product_id', 'batch_id', 'delta', 'reference', 'actor', 'created_at'],
  promotions: ['_id', 'code', 'name', 'percent', 'cap', 'minimum', 'limit', 'used', 'start', 'end', 'active', 'demo', 'created_at'],
  orders: ['_id', 'user_id', 'request_id', 'customer_name', 'customer_phone', 'customer_address', 'customer_note', 'subtotal', 'discount', 'shipping', 'total', 'cost', 'code', 'payment_method', 'payment_status', 'payment_bank_details', 'payment_reference', 'payment_confirmed_at', 'payment_confirmed_by', 'status', 'delivered_at', 'demo', 'created_at'],
  redemptions: ['_id', 'user_id', 'key', 'order_id', 'created_at'],
  returns: ['_id', 'order_id', 'user_id', 'kind', 'reason', 'status', 'response', 'restocked', 'demo', 'created_at'],
  support: ['_id', 'user_id', 'name', 'email', 'message', 'status', 'response', 'demo', 'created_at'],
  content: ['_id', 'name', 'kind', 'body', 'image', 'active', 'demo', 'created_at'],
  settings: ['_id', 'birthday_percent', 'birthday_cap', 'gift_threshold', 'gift_product_id', 'gift_enabled', 'birthday_enabled', 'shipping_fee', 'free_shipping', 'low_stock', 'expiry_days', 'return_days', 'phone', 'email', 'address', 'bank_details', 'cod_enabled', 'bank_enabled', 'version', 'created_at']
};

const fieldMap = {
  orders: {
    'customer.name': 'customer_name',
    'customer.phone': 'customer_phone',
    'customer.address': 'customer_address',
    'customer.note': 'customer_note',
    'payment.method': 'payment_method',
    'payment.status': 'payment_status',
    'payment.bank_details': 'payment_bank_details',
    'payment.reference': 'payment_reference',
    'payment.confirmed_at': 'payment_confirmed_at',
    'payment.confirmed_by': 'payment_confirmed_by'
  }
};

function quoteCol(table, field) {
  const mapped = fieldMap[table]?.[field] || field;
  if (!/^[a-z_][a-z0-9_]*$/i.test(mapped)) throw new Error(`Cột không hợp lệ: ${field}`);
  return `[${mapped}]`;
}

function normalizeRow(row, projection) {
  if (!row) return null;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === undefined) {
      out[k] = v;
    } else if (numericFields.has(k)) {
      out[k] = Number(v);
    } else if (booleanFields.has(k)) {
      out[k] = Boolean(v);
    } else {
      out[k] = v;
    }
  }
  if (projection) {
    for (const [k, include] of Object.entries(projection)) {
      if (!include) delete out[k];
    }
  }
  return out;
}

export async function connectDatabase(config) {
  const driver = await getSqlDriver(config);
  const pool = new driver.ConnectionPool(buildSqlConfig(config));
  try {
    await pool.connect();

    async function exec(session, sqlText, params = []) {
      const run = async () => {
        const request = session ? new driver.Request(session) : pool.request();
        for (const [index, val] of params.entries()) {
          request.input(`p${index}`, val === undefined ? null : val);
        }
        try {
          return await request.query(sqlText);
        } catch (error) {
          if ([2601, 2627].includes(error.number)) error.code = 11000;
          throw error;
        }
      };
      if (session) {
        const next = (session._queue || Promise.resolve()).then(run, run);
        session._queue = next.catch(() => {});
        return next;
      }
      return run();
    }

    const store = {
      driver,
      pool,
      exec,
      client: { close: () => pool.close() },
      c: name => createCollection(store, name),
      async transaction(callback) {
        const tx = new driver.Transaction(pool);
        await tx.begin(driver.ISOLATION_LEVEL.READ_COMMITTED);
        try {
          const result = await callback(tx);
          await tx.commit();
          return result;
        } catch (error) {
          await tx.rollback().catch(() => {});
          if ([2601, 2627].includes(error.number)) error.code = 11000;
          throw error;
        }
      }
    };

    await initialize(store);
    return store;
  } catch (error) {
    await pool.close().catch(() => {});
    throw error;
  }
}

function buildWhere(table, filter = {}, params = []) {
  const validCols = new Set(tableColumns[table] || []);
  const clauses = [];

  for (const [key, cond] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(cond)) {
      const orParts = [];
      for (const sub of cond) {
        const subWhere = buildWhere(table, sub, params);
        if (subWhere !== '1=1') orParts.push(`(${subWhere})`);
      }
      if (orParts.length) clauses.push(`(${orParts.join(' OR ')})`);
      continue;
    }

    if (table === 'orders' && key === 'items' && cond?.$elemMatch) {
      const elem = cond.$elemMatch;
      const pIdIdx = params.push(elem.product_id) - 1;
      const giftIdx = params.push(elem.gift ? 1 : 0) - 1;
      clauses.push(`EXISTS (SELECT 1 FROM dbo.order_items oi WHERE oi.order_id = dbo.orders._id AND oi.product_id = @p${pIdIdx} AND oi.gift = @p${giftIdx})`);
      continue;
    }

    const mapped = fieldMap[table]?.[key] || key;
    if (!validCols.has(mapped)) continue;
    const col = `[${mapped}]`;

    if (cond !== null && typeof cond === 'object' && !(cond instanceof Date)) {
      for (const [op, val] of Object.entries(cond)) {
        if (op === '$options') continue;
        if (op === '$ne') {
          const idx = params.push(typeof val === 'boolean' ? (val ? 1 : 0) : val) - 1;
          clauses.push(`(${col} <> @p${idx} OR ${col} IS NULL)`);
        } else if (op === '$gt') {
          const idx = params.push(val) - 1;
          clauses.push(`${col} > @p${idx}`);
        } else if (op === '$gte') {
          const idx = params.push(val) - 1;
          clauses.push(`${col} >= @p${idx}`);
        } else if (op === '$lt') {
          const idx = params.push(val) - 1;
          clauses.push(`${col} < @p${idx}`);
        } else if (op === '$lte') {
          const idx = params.push(val) - 1;
          clauses.push(`${col} <= @p${idx}`);
        } else if (op === '$in' && Array.isArray(val) && val.length) {
          const inList = val.map(item => `@p${params.push(typeof item === 'boolean' ? (item ? 1 : 0) : item) - 1}`).join(', ');
          clauses.push(`${col} IN (${inList})`);
        } else if (op === '$regex') {
          const raw = String(val).replace(/\\(.)/g, '$1').replace(/[%_[]/g, '[$&]');
          const idx = params.push(`%${raw}%`) - 1;
          clauses.push(`CAST(${col} AS NVARCHAR(MAX)) LIKE @p${idx}`);
        }
      }
    } else if (cond === null) {
      clauses.push(`${col} IS NULL`);
    } else {
      const idx = params.push(typeof cond === 'boolean' ? (cond ? 1 : 0) : cond) - 1;
      clauses.push(`${col} = @p${idx}`);
    }
  }

  return clauses.length ? clauses.join(' AND ') : '1=1';
}

async function hydrateRows(store, table, rows, session, projection) {
  if (!rows.length) return [];
  const normalized = rows.map(r => normalizeRow(r, projection));

  if (table === 'products') {
    const ids = normalized.map(r => r._id);
    const params = [];
    const placeholders = ids.map(id => `@p${params.push(id) - 1}`).join(',');
    const imgRes = await store.exec(session, `SELECT product_id, url FROM dbo.product_images WHERE product_id IN (${placeholders}) ORDER BY sort_order ASC, id ASC`, params);
    const byProd = new Map();
    for (const img of imgRes.recordset) {
      if (!byProd.has(img.product_id)) byProd.set(img.product_id, []);
      byProd.get(img.product_id).push(img.url);
    }
    for (const row of normalized) row.images = byProd.get(row._id) || [];
    return normalized;
  }

  if (table === 'purchases') {
    const ids = normalized.map(r => r._id);
    const params = [];
    const placeholders = ids.map(id => `@p${params.push(id) - 1}`).join(',');
    const itemRes = await store.exec(session, `SELECT purchase_id, product_id, name, quantity, cost, expiry, batch FROM dbo.purchase_items WHERE purchase_id IN (${placeholders}) ORDER BY id ASC`, params);
    const byPurchase = new Map();
    for (const item of itemRes.recordset) {
      if (!byPurchase.has(item.purchase_id)) byPurchase.set(item.purchase_id, []);
      byPurchase.get(item.purchase_id).push({
        product_id: item.product_id,
        name: item.name,
        quantity: Number(item.quantity),
        cost: Number(item.cost),
        expiry: item.expiry,
        batch: item.batch
      });
    }
    for (const row of normalized) row.items = byPurchase.get(row._id) || [];
    return normalized;
  }

  if (table === 'orders') {
    const ids = normalized.map(r => r._id);
    const params = [];
    const placeholders = ids.map(id => `@p${params.push(id) - 1}`).join(',');
    const itemRes = await store.exec(session, `SELECT id, order_id, product_id, name, quantity, price, gift FROM dbo.order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`, params);
    const histRes = await store.exec(session, `SELECT order_id, status, [at], actor FROM dbo.order_history WHERE order_id IN (${placeholders}) ORDER BY id ASC`, params);
    const itemIds = itemRes.recordset.map(i => i.id);
    const allocByItem = new Map();
    if (itemIds.length) {
      const allocParams = [];
      const allocPlaceholders = itemIds.map(id => `@p${allocParams.push(id) - 1}`).join(',');
      const allocRes = await store.exec(session, `SELECT order_item_id, batch_id, quantity, cost FROM dbo.order_allocations WHERE order_item_id IN (${allocPlaceholders}) ORDER BY id ASC`, allocParams);
      for (const a of allocRes.recordset) {
        if (!allocByItem.has(a.order_item_id)) allocByItem.set(a.order_item_id, []);
        allocByItem.get(a.order_item_id).push({
          batch_id: a.batch_id,
          quantity: Number(a.quantity),
          cost: Number(a.cost)
        });
      }
    }
    const itemsByOrder = new Map();
    for (const item of itemRes.recordset) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push({
        product_id: item.product_id,
        name: item.name,
        quantity: Number(item.quantity),
        price: Number(item.price),
        gift: Boolean(item.gift),
        allocations: allocByItem.get(item.id) || []
      });
    }
    const histByOrder = new Map();
    for (const h of histRes.recordset) {
      if (!histByOrder.has(h.order_id)) histByOrder.set(h.order_id, []);
      histByOrder.get(h.order_id).push({
        status: h.status,
        at: h.at,
        ...(h.actor ? { actor: h.actor } : {})
      });
    }
    return normalized.map(r => {
      const order = {
        _id: r._id,
        user_id: r.user_id,
        request_id: r.request_id,
        customer: {
          name: r.customer_name,
          phone: r.customer_phone,
          address: r.customer_address,
          note: r.customer_note || ''
        },
        items: itemsByOrder.get(r._id) || [],
        subtotal: r.subtotal,
        discount: r.discount,
        shipping: r.shipping,
        total: r.total,
        code: r.code || '',
        payment: {
          method: r.payment_method,
          status: r.payment_status,
          bank_details: r.payment_bank_details || '',
          ...(r.payment_reference ? { reference: r.payment_reference } : {}),
          ...(r.payment_confirmed_at ? { confirmed_at: r.payment_confirmed_at } : {}),
          ...(r.payment_confirmed_by ? { confirmed_by: r.payment_confirmed_by } : {})
        },
        status: r.status,
        created_at: r.created_at,
        ...(r.delivered_at ? { delivered_at: r.delivered_at } : {}),
        history: histByOrder.get(r._id) || [],
        cost: r.cost,
        ...(r.demo ? { demo: true } : {}),
        ...(r.local_date ? { local_date: r.local_date } : {})
      };
      return order;
    });
  }

  if (table === 'returns') {
    const ids = normalized.map(r => r._id);
    const params = [];
    const placeholders = ids.map(id => `@p${params.push(id) - 1}`).join(',');
    const allocRes = await store.exec(session, `SELECT return_id, product_id, name, item_quantity, price, batch_id, quantity, cost FROM dbo.return_allocations WHERE return_id IN (${placeholders}) ORDER BY id ASC`, params);
    const byReturn = new Map();
    for (const a of allocRes.recordset) {
      if (!byReturn.has(a.return_id)) byReturn.set(a.return_id, new Map());
      const prodMap = byReturn.get(a.return_id);
      if (!prodMap.has(a.product_id)) {
        prodMap.set(a.product_id, {
          product_id: a.product_id,
          name: a.name,
          quantity: Number(a.item_quantity),
          price: Number(a.price),
          gift: false,
          allocations: []
        });
      }
      prodMap.get(a.product_id).allocations.push({
        batch_id: a.batch_id,
        quantity: Number(a.quantity),
        cost: Number(a.cost)
      });
    }
    for (const row of normalized) {
      if (byReturn.has(row._id)) row.replacement_items = [...byReturn.get(row._id).values()];
      if (row.restocked === null) delete row.restocked;
    }
    return normalized;
  }

  if (table === 'settings') {
    return normalized.map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)));
  }

  return normalized;
}

function flattenDoc(table, doc) {
  if (table !== 'orders') return doc;
  const flat = { ...doc };
  if (doc.customer) {
    flat.customer_name = doc.customer.name;
    flat.customer_phone = doc.customer.phone;
    flat.customer_address = doc.customer.address;
    flat.customer_note = doc.customer.note || '';
  }
  if (doc.payment) {
    flat.payment_method = doc.payment.method;
    flat.payment_status = doc.payment.status;
    flat.payment_bank_details = doc.payment.bank_details || '';
    if (doc.payment.reference !== undefined) flat.payment_reference = doc.payment.reference;
    if (doc.payment.confirmed_at !== undefined) flat.payment_confirmed_at = doc.payment.confirmed_at;
    if (doc.payment.confirmed_by !== undefined) flat.payment_confirmed_by = doc.payment.confirmed_by;
  }
  return flat;
}

async function saveChildRows(store, table, id, doc, session) {
  if (table === 'products' && Array.isArray(doc.images)) {
    await store.exec(session, 'DELETE FROM dbo.product_images WHERE product_id = @p0', [id]);
    for (const [index, url] of doc.images.entries()) {
      await store.exec(session, 'INSERT INTO dbo.product_images (product_id, url, sort_order) VALUES (@p0, @p1, @p2)', [id, url, index]);
    }
  }
  if (table === 'purchases' && Array.isArray(doc.items)) {
    await store.exec(session, 'DELETE FROM dbo.purchase_items WHERE purchase_id = @p0', [id]);
    for (const item of doc.items) {
      await store.exec(
        session,
        'INSERT INTO dbo.purchase_items (purchase_id, product_id, name, quantity, cost, expiry, batch) VALUES (@p0, @p1, @p2, @p3, @p4, @p5, @p6)',
        [id, item.product_id, item.name, item.quantity, item.cost, item.expiry, item.batch]
      );
    }
  }
  if (table === 'orders') {
    if (Array.isArray(doc.items)) {
      await store.exec(session, 'DELETE FROM dbo.order_items WHERE order_id = @p0', [id]);
      for (const item of doc.items) {
        const res = await store.exec(
          session,
          'INSERT INTO dbo.order_items (order_id, product_id, name, quantity, price, gift) OUTPUT INSERTED.id VALUES (@p0, @p1, @p2, @p3, @p4, @p5)',
          [id, item.product_id, item.name, item.quantity, item.price || 0, item.gift ? 1 : 0]
        );
        const orderItemId = res.recordset[0].id;
        for (const alloc of item.allocations || []) {
          await store.exec(
            session,
            'INSERT INTO dbo.order_allocations (order_item_id, batch_id, quantity, cost) VALUES (@p0, @p1, @p2, @p3)',
            [orderItemId, alloc.batch_id, alloc.quantity, alloc.cost || 0]
          );
        }
      }
    }
    if (Array.isArray(doc.history)) {
      await store.exec(session, 'DELETE FROM dbo.order_history WHERE order_id = @p0', [id]);
      for (const h of doc.history) {
        await store.exec(
          session,
          'INSERT INTO dbo.order_history (order_id, status, [at], actor) VALUES (@p0, @p1, @p2, @p3)',
          [id, h.status, h.at || now(), h.actor || null]
        );
      }
    }
  }
  if (table === 'returns' && Array.isArray(doc.replacement_items)) {
    await store.exec(session, 'DELETE FROM dbo.return_allocations WHERE return_id = @p0', [id]);
    for (const item of doc.replacement_items) {
      for (const alloc of item.allocations || []) {
        await store.exec(
          session,
          'INSERT INTO dbo.return_allocations (return_id, product_id, name, item_quantity, price, batch_id, quantity, cost) VALUES (@p0, @p1, @p2, @p3, @p4, @p5, @p6, @p7)',
          [id, item.product_id, item.name, item.quantity, item.price || 0, alloc.batch_id, alloc.quantity, alloc.cost || 0]
        );
      }
    }
  }
}

function createCollection(store, table) {
  if (table === 'carts') {
    return {
      async findOne(filter, options = {}) {
        const res = await store.exec(options.session, 'SELECT product_id AS id, qty FROM dbo.cart_items WHERE user_id = @p0 ORDER BY sort_order ASC, id ASC', [filter._id]);
        return { _id: filter._id, items: res.recordset.map(r => ({ id: r.id, qty: Number(r.qty) })) };
      },
      async updateOne(filter, update, options = {}) {
        const userId = filter._id;
        await store.exec(
          options.session,
          'IF NOT EXISTS (SELECT 1 FROM dbo.carts WHERE _id = @p0) INSERT INTO dbo.carts (_id, updated_at) VALUES (@p0, SYSUTCDATETIME()); ELSE UPDATE dbo.carts SET updated_at = SYSUTCDATETIME() WHERE _id = @p0;',
          [userId]
        );
        if (update.$set?.items) {
          await store.exec(options.session, 'DELETE FROM dbo.cart_items WHERE user_id = @p0', [userId]);
          for (const [index, item] of update.$set.items.entries()) {
            await store.exec(options.session, 'INSERT INTO dbo.cart_items (user_id, product_id, qty, sort_order) VALUES (@p0, @p1, @p2, @p3)', [userId, item.id, item.qty, index]);
          }
        }
        if (update.$pull?.items?.id) {
          await store.exec(options.session, 'DELETE FROM dbo.cart_items WHERE user_id = @p0 AND product_id = @p1', [userId, update.$pull.items.id]);
        }
        return { matchedCount: 1, modifiedCount: 1 };
      }
    };
  }

  if (table === 'favorites') {
    return {
      async findOne(filter, options = {}) {
        const res = await store.exec(options.session, 'SELECT product_id FROM dbo.favorites WHERE user_id = @p0 ORDER BY sort_order ASC', [filter._id]);
        return { _id: filter._id, items: res.recordset.map(r => r.product_id) };
      },
      async updateOne(filter, update, options = {}) {
        const userId = filter._id;
        if (update.$addToSet?.items) {
          await store.exec(
            options.session,
            'IF NOT EXISTS (SELECT 1 FROM dbo.favorites WHERE user_id = @p0 AND product_id = @p1) INSERT INTO dbo.favorites (user_id, product_id) VALUES (@p0, @p1);',
            [userId, update.$addToSet.items]
          );
        }
        if (update.$pull?.items) {
          await store.exec(options.session, 'DELETE FROM dbo.favorites WHERE user_id = @p0 AND product_id = @p1', [userId, update.$pull.items]);
        }
        return { matchedCount: 1, modifiedCount: 1 };
      }
    };
  }

  const validCols = new Set(tableColumns[table] || []);

  return {
    find(filter = {}, options = {}) {
      let sortField = '_id', sortDir = 'ASC', skipVal = 0, limitVal = null;
      const cursor = {
        sort(field, dir = 1) {
          if (typeof field === 'object') {
            const [[k, v]] = Object.entries(field);
            sortField = k; sortDir = v < 0 ? 'DESC' : 'ASC';
          } else {
            sortField = field; sortDir = dir < 0 ? 'DESC' : 'ASC';
          }
          return cursor;
        },
        skip(n) { skipVal = Number(n) || 0; return cursor; },
        limit(n) { limitVal = Number(n); return cursor; },
        async toArray() {
          const params = [];
          const where = buildWhere(table, filter, params);
          const orderCol = quoteCol(table, sortField);
          const lockHint = options.session && table === 'inventory' ? 'WITH (UPDLOCK, ROWLOCK)' : '';
          let paging = '';
          if (limitVal !== null || skipVal > 0) {
            paging = ` OFFSET ${skipVal} ROWS` + (limitVal !== null ? ` FETCH NEXT ${limitVal} ROWS ONLY` : '');
          }
          const sqlText = `SELECT * FROM dbo.[${table}] ${lockHint} WHERE ${where} ORDER BY ${orderCol} ${sortDir}${paging}`;
          const res = await store.exec(options.session, sqlText, params);
          return hydrateRows(store, table, res.recordset, options.session, options.projection);
        }
      };
      return cursor;
    },

    async findOne(filter = {}, options = {}) {
      const rows = await this.find(filter, options).limit(1).toArray();
      return rows[0] || null;
    },

    async countDocuments(filter = {}, options = {}) {
      const params = [];
      const where = buildWhere(table, filter, params);
      const res = await store.exec(options.session, `SELECT COUNT(1) AS cnt FROM dbo.[${table}] WHERE ${where}`, params);
      return Number(res.recordset[0]?.cnt || 0);
    },

    async insertOne(doc, options = {}) {
      const flat = flattenDoc(table, doc);
      const cols = [], placeholders = [], params = [];
      for (const [k, v] of Object.entries(flat)) {
        if (!validCols.has(k) || v === undefined) continue;
        cols.push(`[${k}]`);
        placeholders.push(`@p${params.push(typeof v === 'boolean' ? (v ? 1 : 0) : v) - 1}`);
      }
      await store.exec(options.session, `INSERT INTO dbo.[${table}] (${cols.join(', ')}) VALUES (${placeholders.join(', ')})`, params);
      await saveChildRows(store, table, flat._id, doc, options.session);
      return { insertedId: flat._id };
    },

    async updateOne(filter, update, options = {}) {
      const existing = await this.findOne(filter, options);
      if (!existing) {
        if (!options.upsert) return { matchedCount: 0, modifiedCount: 0 };
        const merged = { ...filter, ...(update.$setOnInsert || {}), ...(update.$set || {}) };
        if (update.$inc) {
          for (const [k, v] of Object.entries(update.$inc)) merged[k] = (merged[k] || 0) + v;
        }
        if (!merged._id) merged._id = uid();
        await this.insertOne(merged, options);
        return { matchedCount: 0, modifiedCount: 1, upsertedId: merged._id };
      }

      const params = [];
      const where = buildWhere(table, filter, params);
      const sets = [];
      const flatSet = flattenDoc(table, update.$set || {});

      for (const [k, v] of Object.entries(flatSet)) {
        const mapped = fieldMap[table]?.[k] || k;
        if (!validCols.has(mapped) || mapped === '_id' || v === undefined) continue;
        const idx = params.push(typeof v === 'boolean' ? (v ? 1 : 0) : v) - 1;
        sets.push(`[${mapped}] = @p${idx}`);
      }

      if (update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          const mapped = fieldMap[table]?.[k] || k;
          if (!validCols.has(mapped)) continue;
          const idx = params.push(v) - 1;
          sets.push(`[${mapped}] = ISNULL([${mapped}], 0) + @p${idx}`);
        }
      }

      let modifiedCount = 0;
      if (sets.length) {
        const res = await store.exec(options.session, `UPDATE dbo.[${table}] SET ${sets.join(', ')} WHERE ${where}`, params);
        modifiedCount = res.rowsAffected?.[0] || 0;
      } else {
        modifiedCount = 1;
      }

      if (update.$set) await saveChildRows(store, table, existing._id, update.$set, options.session);
      if (table === 'orders' && update.$push?.history) {
        const h = update.$push.history;
        await store.exec(
          options.session,
          'INSERT INTO dbo.order_history (order_id, status, [at], actor) VALUES (@p0, @p1, @p2, @p3)',
          [existing._id, h.status, h.at || now(), h.actor || null]
        );
      }

      return { matchedCount: 1, modifiedCount };
    },

    async updateMany(filter, update, options = {}) {
      const params = [];
      const where = buildWhere(table, filter, params);
      const sets = [];
      for (const [k, v] of Object.entries(update.$set || {})) {
        if (!validCols.has(k) || k === '_id') continue;
        const idx = params.push(typeof v === 'boolean' ? (v ? 1 : 0) : v) - 1;
        sets.push(`[${k}] = @p${idx}`);
      }
      if (!sets.length) return { matchedCount: 0, modifiedCount: 0 };
      const res = await store.exec(options.session, `UPDATE dbo.[${table}] SET ${sets.join(', ')} WHERE ${where}`, params);
      return { matchedCount: res.rowsAffected?.[0] || 0, modifiedCount: res.rowsAffected?.[0] || 0 };
    },

    async deleteOne(filter, options = {}) {
      const params = [];
      const where = buildWhere(table, filter, params);
      const res = await store.exec(options.session, `DELETE TOP (1) FROM dbo.[${table}] WHERE ${where}`, params);
      return { deletedCount: res.rowsAffected?.[0] || 0 };
    },

    async deleteMany(filter, options = {}) {
      const params = [];
      const where = buildWhere(table, filter, params);
      const res = await store.exec(options.session, `DELETE FROM dbo.[${table}] WHERE ${where}`, params);
      return { deletedCount: res.rowsAffected?.[0] || 0 };
    },

    async findOneAndUpdate(filter, update, options = {}) {
      if (table === 'rate_limits') {
        const id = filter._id;
        const expires = update.$setOnInsert?.expires || new Date(Date.now() + 1200000);
        const res = await store.exec(
          options.session,
          `MERGE dbo.rate_limits WITH (HOLDLOCK) AS target
           USING (SELECT @p0 AS _id) AS source ON target._id = source._id
           WHEN MATCHED THEN UPDATE SET [count] = target.[count] + 1
           WHEN NOT MATCHED THEN INSERT (_id, [count], expires) VALUES (@p0, 1, @p1)
           OUTPUT INSERTED._id, INSERTED.[count], INSERTED.expires;`,
          [id, expires]
        );
        return normalizeRow(res.recordset[0]);
      }
      await this.updateOne(filter, update, options);
      return this.findOne(filter, options);
    },

    aggregate(pipeline = []) {
      return {
        async toArray() {
          if (table === 'reviews') {
            const res = await store.exec(
              null,
              `SELECT product_id AS _id, AVG(CAST(rating AS FLOAT)) AS rating, COUNT(1) AS [count]
               FROM dbo.reviews WHERE status = 'approved' GROUP BY product_id`
            );
            return res.recordset.map(r => ({ _id: r._id, rating: Number(r.rating), count: Number(r.count) }));
          }
          if (table === 'inventory') {
            const minExpiry = pipeline[0]?.$match?.expiry?.$gte || today();
            const res = await store.exec(
              null,
              `SELECT product_id AS _id, SUM(quantity) AS quantity
               FROM dbo.inventory WHERE expiry >= @p0 GROUP BY product_id`,
              [minExpiry]
            );
            return res.recordset.map(r => ({ _id: r._id, quantity: Number(r.quantity) }));
          }
          if (table === 'orders') {
            const dateMatch = pipeline[2]?.$match?.local_date || {};
            const start = dateMatch.$gte || '1900-01-01';
            const end = dateMatch.$lte || '2999-12-31';
            const res = await store.exec(
              null,
              `SELECT *, CONVERT(VARCHAR(10), DATEADD(HOUR, 7, delivered_at), 23) AS local_date
               FROM dbo.orders
               WHERE status = 'delivered' AND payment_status = 'paid'
                 AND CONVERT(VARCHAR(10), DATEADD(HOUR, 7, delivered_at), 23) BETWEEN @p0 AND @p1`,
              [start, end]
            );
            return hydrateRows(store, 'orders', res.recordset, null);
          }
          return [];
        }
      };
    }
  };
}

async function initialize(store) {
  await store.exec(null, "IF (SELECT is_read_committed_snapshot_on FROM sys.databases WHERE name = DB_NAME()) = 0 EXEC('ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE');");
  const schemaSql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const batches = schemaSql
    .split(/^\s*GO\s*$/im)
    .map(b => b.trim())
    .filter(b => b && !/^IF\s+DB_ID/i.test(b) && !/^USE\s+\[/i.test(b));

  for (const batch of batches) {
    await store.exec(null, batch);
  }

  // Clean up expired sessions and rate limits periodically (equivalent to TTL index)
  await store.exec(null, 'DELETE FROM dbo.sessions WHERE expires <= SYSUTCDATETIME(); DELETE FROM dbo.rate_limits WHERE expires <= SYSUTCDATETIME();');

  if (!await store.c('settings').findOne({ _id: 'initialized' })) await seedCatalog(store);
}

async function seedCatalog(store) {
  // Retain the shop's original product catalog; never seed customer accounts or orders.
  const data = JSON.parse(await readFile(new URL('./seed.json', import.meta.url), 'utf8'));
  const { c } = store;
  await store.transaction(async session => {
    const insert = (collection, id, values) => c(collection).updateOne({ _id: id }, { $setOnInsert: values }, { upsert: true, session });
    for (const { id, ...category } of data.categories) await insert('categories', id, { ...category, active: true });
    for (const brand of new Set([...data.products.map(p => p.brand), 'MÂY GIFT'])) {
      await c('brands').updateOne({ name: brand }, { $setOnInsert: { _id: uid(), name: brand, active: true } }, { upsert: true, session });
    }
    for (const [id, name] of Object.entries({ all: 'Mọi loại da', dry: 'Da khô', oily: 'Da dầu', sensitive: 'Da nhạy cảm' })) {
      await insert('skin_types', id, { name, active: true });
    }
    await insert('warehouses', 'main', { name: 'Kho chính', address: '', active: true });
    for (const { id, ...product } of data.products) {
      await insert('products', String(id), { ...product, slug: String(id), active: true, featured: true, created_at: now(), images: [], skin_type: 'all', sold: 0 });
      await insert('inventory', `seed-${id}`, { product_id: String(id), name: product.name, warehouse_id: 'main', quantity: 50,
        cost: Math.floor(product.price * .6), expiry: today(daysFromNow(730)), batch: 'OPENING', created_at: now() });
    }
    await insert('products', 'gift', { name: 'Combo mẫu thử Mây', slug: 'gift', price: 0, old: 0, category: 'combo',
      brand: 'MÂY GIFT', skin_type: 'all', gift_only: true, active: true, type: 'set', color: '#bf8391', bg: '#f2e3e5', label: 'GIFT',
      size: 'Combo mẫu thử', desc: 'Quà tặng theo giá trị đơn.', use: '', badge: 'Quà tặng', images: [], sold: 0, created_at: now() });
    await insert('inventory', 'seed-gift', { product_id: 'gift', name: 'Combo mẫu thử Mây', warehouse_id: 'main', quantity: 100, cost: 10000,
      expiry: today(daysFromNow(730)), batch: 'OPENING', created_at: now() });
    await insert('settings', 'shop', { birthday_percent: 50, birthday_cap: 100000, gift_threshold: 100000,
      gift_product_id: 'gift', gift_enabled: true, birthday_enabled: true, shipping_fee: 30000, free_shipping: 499000,
      low_stock: 10, expiry_days: 60, return_days: 14, phone: '', email: '', address: '', bank_details: '', cod_enabled: true, bank_enabled: false });
    await insert('settings', 'initialized', { version: 1 });
  });
}
