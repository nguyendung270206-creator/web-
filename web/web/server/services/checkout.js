import { Problem, document, text, integer, uid, now, today, pick } from '../common.js';
import { available, allocate, restore } from './inventory.js';

const transitions = { pending: ['confirmed', 'cancelled'], confirmed: ['shipping', 'cancelled'], shipping: ['delivered'] };

export async function quote(store, user, rawCode = '', session) {
  const { c } = store, settings = await document(c('settings'), 'shop', session);
  const cart = await c('carts').findOne({ _id: user._id }, { session });
  if (!cart?.items.length) throw new Problem('Giỏ hàng đang trống.');
  let subtotal = 0, discount = 0, redemption = null, promotionId = null;
  const items = [];
  for (const row of cart.items) {
    const p = await c('products').findOne({ _id: row.id }, { session });
    if (!p) throw new Problem('Một sản phẩm trong giỏ không còn được bán.', 409, 'CART_UNAVAILABLE');
    if (!p.active || p.gift_only || row.qty > await available(store, p._id, session)) throw new Problem(`${p.name}: không đủ hàng có thể bán.`, 409, 'CART_UNAVAILABLE');
    items.push({ product_id: p._id, name: p.name, quantity: row.qty, price: p.price, gift: false });
    subtotal += p.price * row.qty;
  }
  const code = rawCode.trim().toUpperCase();
  if (code === 'SINHNHAT') {
    if (!settings.birthday_enabled || !user.birthday || user.birthday.slice(5, 7) !== today().slice(5, 7)) throw new Problem('Mã SINHNHAT chỉ áp dụng trong tháng sinh nhật đã đăng ký.', 400, 'COUPON_INVALID');
    redemption = 'birthday:' + today().slice(0, 4);
    if (await c('redemptions').findOne({ user_id: user._id, key: redemption }, { session })) throw new Problem('Bạn đã sử dụng ưu đãi sinh nhật năm nay.', 400, 'COUPON_INVALID');
    discount = Math.min(Math.floor(subtotal * settings.birthday_percent / 100), settings.birthday_cap);
  } else if (code) {
    const promo = await c('promotions').findOne({ code, active: true }, { session });
    if (!promo || promo.start > today() || promo.end < today()) throw new Problem('Mã giảm giá không tồn tại hoặc ngoài thời gian áp dụng.', 400, 'COUPON_INVALID');
    if (subtotal < promo.minimum || (promo.used || 0) >= promo.limit) throw new Problem('Đơn chưa đủ giá trị hoặc mã đã hết lượt sử dụng.', 400, 'COUPON_INVALID');
    discount = Math.min(Math.floor(subtotal * promo.percent / 100), promo.cap);
    promotionId = promo._id;
  }
  discount = Math.min(discount, subtotal);
  let gift = null;
  if (settings.gift_enabled && subtotal - discount >= settings.gift_threshold) {
    const p = await c('products').findOne({ _id: settings.gift_product_id, active: true }, { session });
    // Subtract paid quantities if the configured gift is also sold in this cart.
    const reserved = items.filter(item => item.product_id === p?._id).reduce((sum, item) => sum + item.quantity, 0);
    if (p && await available(store, p._id, session) > reserved) gift = { product_id: p._id, name: p.name, quantity: 1, price: 0, gift: true };
  }
  const shipping = subtotal - discount >= settings.free_shipping ? 0 : settings.shipping_fee;
  return { items, subtotal, discount, shipping, total: subtotal - discount + shipping, gift, code, redemption, promotion_id: promotionId };
}

export async function placeOrder(store, user, data, session) {
  const { c } = store, requestId = text(data, 'request_id', 10, 100);
  const previous = await c('orders').findOne({ user_id: user._id, request_id: requestId }, { session });
  if (previous) return previous;
  const customer = { name: text(data, 'name', 2, 80), phone: text(data, 'phone', 10, 13), address: text(data, 'address', 10, 400), note: text(data, 'note', 0, 300) };
  if (!/^(0\d{9}|\+84\d{9})$/.test(customer.phone)) throw new Problem('Số điện thoại không hợp lệ.');
  const settings = await document(c('settings'), 'shop', session), method = text(data, 'payment_method', 2, 10);
  if (!['cod', 'bank', 'qr'].includes(method) || (method !== 'qr' && !settings[method + '_enabled'])) throw new Problem('Phương thức thanh toán chưa được hỗ trợ.');
  if (method === 'bank' && !settings.bank_details) throw new Problem('Cửa hàng chưa cấu hình thông tin chuyển khoản.');
  const pricing = await quote(store, user, text(data, 'code', 0, 40), session);
  if (integer(data, 'expected_total', 0, 1e13) !== pricing.total || text(data, 'expected_gift', 0, 100) !== (pricing.gift?.product_id || '')) {
    throw new Problem('Giá hoặc quà tặng đã thay đổi. Quay lại giỏ hàng để kiểm tra trước khi đặt.', 409);
  }
  const id = 'MAY-' + uid().slice(0, 12).toUpperCase();
  const items = [...pricing.items, ...(pricing.gift ? [pricing.gift] : [])];
  for (const item of items) item.allocations = await allocate(store, item.product_id, item.quantity, id, user._id, session);
  const qrPaid = method === 'qr' && Boolean(data.qr_simulated);
  const qrRef = 'QR-' + requestId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase();
  const order = { _id: id, user_id: user._id, request_id: requestId, customer, items,
    ...pick(pricing, ['subtotal', 'discount', 'shipping', 'total', 'code']),
    payment: {
      method,
      status: qrPaid ? 'paid' : 'unpaid',
      bank_details: method === 'bank' ? settings.bank_details : method === 'qr' ? (settings.bank_details || 'VietQR · MÂY BEAUTY CLUB · MB Bank 0988886868') : '',
      ...(qrPaid ? { reference: qrRef, confirmed_at: now(), confirmed_by: user._id } : {})
    },
    status: 'pending', created_at: now(), history: [{ status: 'pending', at: now() }],
    cost: items.reduce((sum, item) => sum + item.allocations.reduce((total, a) => total + a.quantity * a.cost, 0), 0) };
  await c('orders').insertOne(order, { session });
  if (pricing.redemption) await c('redemptions').insertOne({ _id: uid(), user_id: user._id, key: pricing.redemption, order_id: id, created_at: now() }, { session });
  if (pricing.promotion_id) await c('promotions').updateOne({ _id: pricing.promotion_id }, { $inc: { used: 1 } }, { session });
  await c('carts').updateOne({ _id: user._id }, { $set: { items: [] } }, { session });
  return order;
}

export async function transition(store, order, target, actor, session) {
  if (!transitions[order.status]?.includes(target)) throw new Problem('Không thể chuyển sang trạng thái này.', 409);
  const { c } = store, values = { status: target };
  if (target === 'cancelled') {
    await restore(store, order.items, 'cancel:' + order._id, actor, session);
    if (order.payment.status === 'paid') values['payment.status'] = 'refund_pending';
    if (order.code && order.code !== 'SINHNHAT') {
      await c('promotions').updateOne({ code: order.code, used: { $gt: 0 } }, { $inc: { used: -1 } }, { session });
    }
  }
  if (target === 'delivered') {
    values.delivered_at = now();
    for (const item of order.items) if (!item.gift) await c('products').updateOne({ _id: item.product_id }, { $inc: { sold: item.quantity } }, { session });
  }
  await c('orders').updateOne({ _id: order._id }, { $set: values, $push: { history: { status: target, at: now(), actor } } }, { session });
  return document(c('orders'), order._id, session);
}
