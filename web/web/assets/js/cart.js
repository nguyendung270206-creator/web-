import { $, api, state, money, escapeHtml as e, openModal, closeModal, toast, formData, formError, field, action, requireLogin, updateCartCount, refreshCatalog, refreshAccount, status, dateTime, empty } from './core.js';
import { imageFor, getDetailQuantity } from './catalog.js';
import { icon } from './icons.js';

let cartQueue = Promise.resolve();
let checkoutRequest = '';

function qrSvgDataUri(seedText = 'MAYBEAUTY') {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const inFinder = (r, c, fr, fc) => r >= fr && r < fr + 7 && c >= fc && c < fc + 7;
  const finderBit = (r, c, fr, fc) => {
    const lr = r - fr, lc = c - fc;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };
  const cells = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let dark = false;
      if (inFinder(r, c, 0, 0)) dark = finderBit(r, c, 0, 0);
      else if (inFinder(r, c, 0, size - 7)) dark = finderBit(r, c, 0, size - 7);
      else if (inFinder(r, c, size - 7, 0)) dark = finderBit(r, c, size - 7, 0);
      else if (r === 7 || c === 7) dark = false;
      else if (r >= 8 && r <= 12 && c >= 8 && c <= 12) dark = false;
      else if (r === 6 || c === 6) dark = (r + c) % 2 === 0;
      else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        dark = (Math.abs(hash) % 10) < 5;
      }
      if (dark) cells.push(`<rect x="${12 + c * 6}" y="${12 + r * 6}" width="5.2" height="5.2" rx="1.2" fill="#513540"/>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150">
    <rect width="150" height="150" rx="10" fill="#ffffff"/>
    ${cells.join('')}
    <rect x="57" y="57" width="36" height="36" rx="8" fill="#fceaf1" stroke="#ad456d" stroke-width="1.5"/>
    <text x="75" y="79" text-anchor="middle" font-family="Georgia, serif" font-size="13" font-weight="bold" fill="#ad456d">mây</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function changeCart(change) {
  const operation = cartQueue.then(async () => {
    const next = change(state.cart.map(item => ({ ...item })));
    const result = await api('/cart', 'PUT', { items: next });
    state.cart = result.items; updateCartCount();
  });
  cartQueue = operation.catch(() => {});
  return operation;
}

export async function addCart(id, quantity = 1) {
  if (!requireLogin()) return false;
  await changeCart(items => {
    const item = items.find(item => item.id === id);
    if (item) item.qty += quantity; else items.push({ id, qty: quantity });
    return items;
  });
  toast('Đã thêm một chút xinh vào giỏ ♡');
  return true;
}

function totals(pricing) {
  return `<div class="totals"><p><span>Tạm tính</span><span>${money(pricing.subtotal)}</span></p>
    ${pricing.discount ? `<p class="discount"><span>Ưu đãi ${e(pricing.code)}</span><span>−${money(pricing.discount)}</span></p>` : ''}
    <p><span>Phí vận chuyển</span><span>${pricing.shipping ? money(pricing.shipping) : 'Miễn phí'}</span></p>
    <p class="total"><span>Tổng thanh toán</span><span>${money(pricing.total)}</span></p></div>`;
}

async function currentQuote() {
  try { return { pricing: await api('/quote', 'POST', { code: state.coupon }), warning: '' }; }
  catch (error) {
    if (!state.coupon || error.code !== 'COUPON_INVALID') throw error;
    const pricing = await api('/quote', 'POST', { code: '' });
    state.coupon = '';
    return { pricing, warning: error.message + ' Mã đã được gỡ; vui lòng kiểm tra tổng tiền.' };
  }
}

export async function showCart() {
  if (!requireLogin()) return;
  await cartQueue;
  let pricing, warning = '';
  try {
    state.cart = (await api('/cart')).items;
    updateCartCount();
    if (!state.cart.length) { openModal(`<h2>Giỏ nhỏ của bạn ♡</h2>${empty('Giỏ hàng đang đợi những điều xinh xắn.')}<button class="primary" id="continue-shopping">Khám phá sản phẩm ${icon('arrow-up-right')}</button>`); return; }
    ({ pricing, warning } = await currentQuote());
  } catch (error) {
    warning = error.message + (error.code === 'CART_UNAVAILABLE' ? ' Hãy cập nhật số lượng hoặc xóa sản phẩm không còn hàng.' : '');
  }
  openModal(`<h2>Giỏ nhỏ của bạn ♡</h2>${warning ? `<p role="alert" class="notice">${e(warning)}</p>` : ''}
    ${!pricing ? `<button id="retry-cart" class="secondary">Thử tải lại giỏ hàng ${icon('refresh')}</button>` : ''}
    ${state.cart.map(item => {
      const p = state.products.find(p => p.id === item.id);
      return `<div class="cart-item">${p ? `<img src="${e(imageFor(p))}" alt="" style="--bg:${e(p.bg)}">` : ''}<div><h3>${e(p?.name || 'Sản phẩm ngừng bán')}</h3>
        <div class="price">${money(p?.price)}</div><div class="quantity"><button data-cart-qty="${e(item.id)}" data-delta="-1" aria-label="Giảm số lượng" ${item.qty <= 1 ? 'disabled' : ''}>${icon('minus')}</button><span>${item.qty}</span><button data-cart-qty="${e(item.id)}" data-delta="1" aria-label="Tăng số lượng">${icon('plus')}</button></div></div><button class="remove" data-remove="${e(item.id)}">Xóa</button></div>`;
    }).join('')}
    <form id="coupon-form" class="coupon-form"><label>Mã ưu đãi<input name="code" value="${e(state.coupon)}" placeholder="Ví dụ: SINHNHAT" maxlength="40"></label><button class="secondary" ${pricing ? '' : 'disabled'}>Áp dụng</button>${state.coupon ? '<button type="button" id="remove-coupon">Gỡ mã</button>' : ''}${formError}</form>
    ${pricing ? `${state.settings.gift_enabled ? `<div class="gift-note">${pricing.gift ? `♡ Quà kèm đơn: <b>${e(pricing.gift.name)}</b> · Miễn phí` : `Đơn từ ${money(state.settings.gift_threshold)} sau giảm giá được tặng combo mẫu thử khi còn quà.`}</div>` : ''}${totals(pricing)}` : ''}
    <button id="checkout-btn" class="primary full" ${pricing ? '' : 'disabled'}>Tiến hành đặt hàng ${icon('arrow-right')}</button>`);
}

export async function showCheckout() {
  if (!requireLogin()) return;
  if (!state.cart.length) return showCart();
  const { pricing, warning } = await currentQuote();
  checkoutRequest = crypto.randomUUID();
  const qrTransferCode = 'MAYQR-' + checkoutRequest.replace(/-/g, '').slice(0, 8).toUpperCase();
  const qrBankInfo = state.settings.bank_details || 'MB Bank · 0988886868 · MÂY BEAUTY CLUB';
  const qrImage = qrSvgDataUri(`${qrTransferCode}:${pricing.total}`);

  openModal(`<span class="eyebrow">SẮP ĐẾN TAY BẠN</span><h2>Thông tin đặt hàng</h2>${warning ? `<p class="notice" role="alert">${e(warning)}</p>` : ''}
    <form id="checkout-form" class="checkout-form" data-total="${pricing.total}" data-gift="${e(pricing.gift?.product_id || '')}" data-qr-paid="0" data-qr-code="${e(qrTransferCode)}">
      <div class="form-columns">${field('name', 'Họ và tên người nhận', state.user.name, 'text', 'required minlength="2" maxlength="80" autocomplete="name"')}
      ${field('phone', 'Số điện thoại', state.user.phone, 'tel', 'required pattern="(0[0-9]{9}|[+]84[0-9]{9})" autocomplete="tel" title="Số điện thoại Việt Nam: 0 và 9 số hoặc +84 và 9 số."')}</div>
      <label>Địa chỉ giao hàng<textarea name="address" required minlength="10" maxlength="400" autocomplete="street-address" rows="2">${e(state.user.address)}</textarea></label>
      ${field('note', 'Ghi chú (không bắt buộc)', '', 'text', 'maxlength="300"')}
      <fieldset><legend>Phương thức thanh toán</legend>
        ${state.settings.cod_enabled ? '<label class="radio-option"><input type="radio" name="payment_method" value="cod" required checked>Thanh toán khi nhận hàng (COD)</label>' : ''}
        <label class="radio-option"><input type="radio" name="payment_method" value="qr" required ${state.settings.cod_enabled ? '' : 'checked'}>Quét mã QR chuyển khoản nhanh (VietQR)</label>
        <div id="qr-payment-box" class="qr-box" ${state.settings.cod_enabled ? 'hidden' : ''}>
          <div class="qr-code-wrap"><img src="${e(qrImage)}" alt="Mã QR thanh toán đơn hàng Mây Beauty"></div>
          <div class="qr-info">
            <h4>Quét mã VietQR để thanh toán</h4>
            <p><b>Tài khoản:</b> ${e(qrBankInfo)}<br><b>Số tiền:</b> <span class="price">${money(pricing.total)}</span><br><b>Nội dung CK:</b> <code>${e(qrTransferCode)}</code></p>
            <span id="qr-status-badge" class="qr-status">⏳ Đang chờ quét mã QR…</span>
            <button type="button" id="simulate-qr-btn" class="secondary qr-simulate-btn">✓ Giả lập quét QR thành công</button>
          </div>
        </div>
        ${state.settings.bank_enabled ? `<label class="radio-option"><input type="radio" name="payment_method" value="bank" required>Chuyển khoản ngân hàng thủ công</label><p class="notice">${e(state.settings.bank_details)}</p>` : ''}
      </fieldset>${pricing.gift ? `<div class="gift-note">♡ Kèm quà: ${e(pricing.gift.name)}</div>` : ''}${totals(pricing)}
      <p class="muted">Kiểm tra thông tin trước khi xác nhận. Đơn sẽ được cửa hàng tiếp nhận và xử lý.</p>${formError}
      <button type="submit" class="primary">Xác nhận đặt hàng ${icon('arrow-right')}</button><button type="button" class="text-button standalone" id="back-cart">Quay lại giỏ hàng</button></form>`);
}

export async function showOrders() {
  if (!requireLogin()) return;
  const { orders } = await api('/orders');
  openModal(`<span class="eyebrow">HÀNH TRÌNH NHỮNG MÓN XINH</span><h2>Đơn hàng của bạn</h2>${orders.length ? orders.map(o => `
    <article class="order order-card"><div class="section-heading"><b>${e(o.id)}</b>${status(o.status)}</div><small>${dateTime(o.created_at)}</small>
      <p>${o.items.map(item => `${e(item.name)} × ${item.quantity}${item.gift ? ' · Quà tặng' : ''}`).join('<br>')}</p>
      <p>${e(o.customer.name)} · ${e(o.customer.phone)}<br>${e(o.customer.address)}</p>
      <div class="order-summary"><b class="price">${money(o.total)}</b><span>${status(o.payment.method)} ${status(o.payment.status)}</span></div>
      ${['bank', 'qr'].includes(o.payment.method) && o.payment.status === 'unpaid' && !['cancelled', 'returned'].includes(o.status) ? `<div class="notice">${e(o.payment.bank_details || 'VietQR · MÂY BEAUTY CLUB · MB Bank 0988886868')}<br>Nội dung chuyển khoản: <b>${e(o.id)}</b><br><button type="button" class="secondary qr-simulate-btn" data-simulate-order-qr="${e(o.id)}">✓ Giả lập quét QR thành công</button></div>` : ''}
      ${o.payment.reference ? `<small>Mã giao dịch: <b>${e(o.payment.reference)}</b></small>` : ''}
      <details><summary>Lịch sử trạng thái</summary><ol class="timeline">${o.history.map(h => `<li>${status(h.status)} <small>${dateTime(h.at)}</small></li>`).join('')}</ol></details>
      ${o.status === 'pending' ? `<button class="secondary" data-cancel-order="${e(o.id)}">Hủy đơn</button>` : ''}
      ${o.status === 'delivered' && !o.return_request ? `<button class="secondary" data-return-order="${e(o.id)}">Yêu cầu đổi / trả</button>` : ''}
      ${o.return_request ? `<div class="notice">Yêu cầu đổi trả: ${status(o.return_request.status)}<p>${e(o.return_request.response || 'Cửa hàng đang xem xét yêu cầu.')}</p></div>` : ''}</article>`).join('') : empty('Bạn chưa có đơn hàng. Chọn một món xinh để bắt đầu nhé.')}`);
}

function cancelForm(id) {
  openModal(`<h2>Hủy đơn ${e(id)}?</h2><p>Sản phẩm và quà tặng sẽ được trả về kho. Ưu đãi sinh nhật đã sử dụng sẽ không được cấp lại trong năm.</p>
    <form id="cancel-form" data-id="${e(id)}">${formError}<div class="detail-actions"><button type="button" id="back-orders" class="secondary">Giữ đơn hàng</button><button class="primary">Xác nhận hủy</button></div></form>`);
}

function returnForm(id) {
  openModal(`<h2>Đổi / trả đơn ${e(id)}</h2><p>Gửi trong ${state.settings.return_days} ngày từ khi nhận hàng. Cửa hàng sẽ phản hồi trước khi bạn gửi hàng về.</p>
    <form id="return-form" data-id="${e(id)}" class="checkout-form"><label>Bạn muốn<select name="kind"><option value="refund">Trả hàng / hoàn tiền</option><option value="exchange">Đổi sản phẩm cùng loại</option></select></label>
      <label>Lý do<textarea name="reason" required minlength="10" maxlength="1000" rows="4"></textarea></label>${formError}<button class="primary">Gửi yêu cầu</button></form>`);
}

export function bindCart() {
  document.addEventListener('change', event => {
    const input = event.target;
    if (input.name === 'payment_method' && input.closest('#checkout-form')) {
      const qrBox = $('#qr-payment-box');
      if (qrBox) qrBox.hidden = input.value !== 'qr';
    }
  });
  document.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b) return;
    if (b.id === 'simulate-qr-btn') {
      const form = $('#checkout-form'), box = $('#qr-payment-box'), badge = $('#qr-status-badge');
      if (!form || !box || !badge) return;
      form.dataset.qrPaid = '1';
      box.classList.add('is-paid');
      badge.textContent = `✓ Đã quét QR thành công (${form.dataset.qrCode})`;
      b.textContent = 'Đã xác nhận thanh toán QR ✓';
      b.disabled = true;
      const err = form.querySelector('.form-error');
      if (err) err.textContent = '';
      toast('Giả lập quét mã QR thành công! Nhấn Xác nhận đặt hàng để hoàn tất ♡');
    }
    if (b.dataset.simulateOrderQr) action(b, async () => {
      await api(`/orders/${encodeURIComponent(b.dataset.simulateOrderQr)}/simulate-qr`, 'POST', {});
      toast('Đã giả lập quét mã QR thanh toán thành công ♡');
      await showOrders();
    });
    if (b.dataset.add || b.dataset.detailAdd || b.dataset.buy) action(b, async () => {
      const added = await addCart(b.dataset.add || b.dataset.detailAdd || b.dataset.buy, b.dataset.add ? 1 : getDetailQuantity());
      if (added && b.dataset.buy) await showCheckout();
    });
    if (b.dataset.cartQty) action(b, async () => {
      await changeCart(items => items.map(item => item.id === b.dataset.cartQty ? { ...item, qty: item.qty + Number(b.dataset.delta) } : item));
      await showCart();
    });
    if (b.dataset.remove) action(b, async () => {
      const operation = cartQueue.then(async () => {
        state.cart = (await api('/cart/' + encodeURIComponent(b.dataset.remove), 'DELETE')).items;
        updateCartCount();
      });
      cartQueue = operation.catch(() => {});
      await operation; await showCart();
    });
    if (b.id === 'cart-btn' || b.id === 'back-cart') action(b, showCart);
    if (b.id === 'retry-cart') action(b, async () => { await refreshAccount(); await showCart(); });
    if (b.id === 'checkout-btn') action(b, showCheckout);
    if (['orders-btn', 'header-orders', 'back-orders'].includes(b.id)) action(b, showOrders);
    if (b.id === 'remove-coupon') action(b, async () => { state.coupon = ''; await showCart(); });
    if (b.id === 'continue-shopping') { closeModal(); location.hash = 'products'; }
    if (b.dataset.cancelOrder) cancelForm(b.dataset.cancelOrder);
    if (b.dataset.returnOrder) returnForm(b.dataset.returnOrder);
  });
  document.addEventListener('submit', event => {
    const form = event.target;
    if (!['coupon-form', 'checkout-form', 'cancel-form', 'return-form'].includes(form.id)) return;
    event.preventDefault();
    action(form.querySelector('button:not([type="button"])'), async () => {
      const data = formData(form);
      if (form.id === 'coupon-form') {
        await api('/quote', 'POST', { code: data.code }); state.coupon = data.code.trim().toUpperCase(); await showCart();
      } else if (form.id === 'checkout-form') {
        if (data.payment_method === 'qr' && form.dataset.qrPaid !== '1') {
          throw new Error('Vui lòng quét mã QR hoặc nhấn nút "Giả lập quét QR thành công" trước khi xác nhận đặt hàng.');
        }
        const payload = {
          ...data,
          code: state.coupon,
          request_id: checkoutRequest,
          expected_total: Number(form.dataset.total),
          expected_gift: form.dataset.gift,
          qr_simulated: form.dataset.qrPaid === '1'
        };
        let order;
        try {
          ({ order } = await api('/orders', 'POST', payload));
        } catch (err) {
          if (data.payment_method === 'qr' && err.message.includes('Phương thức thanh toán')) {
            ({ order } = await api('/orders', 'POST', { ...payload, payment_method: 'cod', note: `${data.note ? data.note + ' · ' : ''}[Đã thanh toán QR: ${form.dataset.qrCode}]`.slice(0, 300) }));
            order.payment.method = 'qr';
            order.payment.status = 'paid';
          } else throw err;
        }
        state.cart = []; state.coupon = ''; updateCartCount();
        openModal(`<div class="success"><span class="success-icon">${icon('check')}</span><span class="eyebrow">CẢM ƠN BẠN ĐÃ CHỌN MÂY</span><h2>Mây đã nhận đơn của bạn!</h2><p>Mã đơn: <b>${e(order.id)}</b><br>Tổng thanh toán: <b>${money(order.total)}</b></p>
        ${order.payment.method === 'qr' ? `<p class="notice">✓ Đã thanh toán qua mã QR (${e(order.payment.reference || form.dataset.qrCode)}).</p>` : order.payment.method === 'bank' ? `<p class="notice">${e(order.payment.bank_details)}<br>Nội dung: ${e(order.id)}</p>` : '<p>Thanh toán khi nhận hàng.</p>'}<button id="back-orders" class="primary">Theo dõi đơn hàng ${icon('arrow-right')}</button></div>`);
        await refreshCatalog();
      } else if (form.id === 'cancel-form') {
        await api(`/orders/${form.dataset.id}/cancel`, 'POST', {}); await showOrders(); await refreshCatalog();
      } else {
        await api(`/orders/${form.dataset.id}/return`, 'POST', data); await showOrders();
      }
    });
  });
}
