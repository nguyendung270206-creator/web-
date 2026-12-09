import { $, api, state, escapeHtml as e, money, openModal, toast, action, formData, formError, requireLogin, empty } from './core.js';
import { productArt } from './product-art.js';
import { icon } from './icons.js';

const filters = { category: 'all', query: '', brand: '', min: '', max: '', skin: '', collection: 'all', limit: 8 };
let detailQuantity = 1;
let detailRequest = 0;
export const imageFor = p => p.images?.[0] || productArt(p);

export function productCard(p) {
  const favorite = state.favorites.includes(p.id);
  return `<article class="product-card" style="--bg:${e(p.bg)}">
    ${p.badge ? `<span class="badge">${e(p.badge)}</span>` : ''}
    <button class="favorite-toggle ${favorite ? 'selected' : ''}" data-favorite="${e(p.id)}" aria-label="${favorite ? 'Bỏ yêu thích' : 'Yêu thích'} ${e(p.name)}" aria-pressed="${favorite}">${icon('heart')}</button>
    <button class="product-image" data-product="${e(p.id)}" aria-label="Xem ${e(p.name)}"><img src="${e(imageFor(p))}" alt="${e(p.name)}" loading="lazy"></button>
    <div class="product-info"><div class="brand">${e(p.brand)}</div><a href="#product/${e(p.id)}" class="product-title">${e(p.name)}</a>
      <div class="volume">${e(p.size)}</div><div class="prices"><span class="price">${money(p.price)}</span>${p.old > p.price ? `<del>${money(p.old)}</del>` : ''}</div>
      <div class="product-bottom"><span>${p.rating ? `<span class="rating">★</span> ${p.rating.toFixed(1)} · ` : ''}Đã bán ${p.sold || 0}</span>
      <button class="add-mini" data-add="${e(p.id)}" ${p.stock ? '' : 'disabled'} aria-label="Thêm ${e(p.name)} vào giỏ">${p.stock ? icon('plus') : 'Hết'}</button></div></div></article>`;
}

export function renderCatalog() {
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  $('#filters').innerHTML = [{ id: 'all', name: 'Tất cả' }, ...state.categories].map(c => `<button data-filter="${e(c.id)}" class="${filters.category === c.id ? 'active' : ''}" aria-pressed="${filters.category === c.id}">${e(c.name)}</button>`).join('');
  $('#categories').innerHTML = state.categories.map(c => {
    const product = state.products.find(p => p.category === c.id);
    return `<button class="category ${filters.category === c.id ? 'active' : ''}" data-category="${e(c.id)}" style="--bg:${e(c.bg || '#eee8f5')}">
      <div class="category-art">${product ? `<img src="${e(imageFor(product))}" alt="">` : '<span class="flower">✿</span>'}</div><b>${e(c.name)}</b><small>${e(c.sub)}</small></button>`;
  }).join('');
  let products = state.products.filter(p => (filters.category === 'all' || p.category === filters.category) &&
    normalize(p.name + ' ' + p.brand + ' ' + p.size).includes(normalize(filters.query.trim())) &&
    (!filters.brand || p.brand === filters.brand) && (!filters.skin || p.skin_type === filters.skin) &&
    (filters.min === '' || p.price >= Number(filters.min)) && (filters.max === '' || p.price <= Number(filters.max)));
  if (filters.collection === 'favorites') products = products.filter(p => state.favorites.includes(p.id));
  if (filters.collection === 'sale') products = products.filter(p => p.old > p.price);
  if (filters.collection === 'featured') products = products.filter(p => p.featured);
  const sort = filters.collection === 'new' ? 'new' : filters.collection === 'best' ? 'best' : $('#sort').value;
  if (sort === 'low') products.sort((a, b) => a.price - b.price);
  if (sort === 'high') products.sort((a, b) => b.price - a.price);
  if (sort === 'name') products.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  if (sort === 'best') products.sort((a, b) => b.sold - a.sold);
  if (sort === 'new') products.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  $('#results').textContent = `${products.length} sản phẩm${filters.query ? ' cho “' + filters.query + '”' : ''}`;
  $('#product-grid').innerHTML = products.slice(0, filters.limit).map(productCard).join('') || `<div class="empty">Chưa tìm thấy món phù hợp.<br><button class="secondary" id="reset-search">Xóa bộ lọc</button></div>`;
  $('#load-more').hidden = products.length <= filters.limit;
  document.querySelectorAll('[data-collection]').forEach(b => { b.classList.toggle('active', b.dataset.collection === filters.collection); b.setAttribute('aria-pressed', b.dataset.collection === filters.collection); });
}

export function setupCatalog() {
  $('#brand-filter').innerHTML = '<option value="">Mọi thương hiệu</option>' + state.brands.map(b => `<option value="${e(b.name)}">${e(b.name)}</option>`).join('');
  $('#skin-filter').innerHTML = '<option value="">Mọi loại da</option>' + state.skin_types.map(s => `<option value="${e(s.id)}">${e(s.name)}</option>`).join('');
  $('#brand-filter').value = filters.brand;
  $('#skin-filter').value = filters.skin;
  renderCatalog(); renderContent();
}

function renderContent() {
  const preferred = ['6', '14', '2'].map(id => state.products.find(p => p.id === id)).filter(Boolean);
  const picks = [...preferred, ...state.products.filter(p => !preferred.includes(p))].slice(0, 3);
  $('#hero-products').innerHTML = picks.map((p, index) => `<button class="hero-product hero-product-${index}" data-product="${e(p.id)}" aria-label="Khám phá ${e(p.name)}"><img src="${e(imageFor(p))}" alt="${e(p.name)}"></button>`).join('');
  const banners = state.content.filter(c => c.kind === 'banner');
  $('#campaigns').innerHTML = banners.map(c => `<article class="campaign">${c.image ? `<img src="${e(c.image)}" alt="" loading="lazy">` : ''}<div><h3>${e(c.name)}</h3><p>${e(c.body)}</p></div></article>`).join('');
  $('#articles').innerHTML = state.content.filter(c => c.kind === 'article').map(c => `<article class="article-card">${c.image ? `<img src="${e(c.image)}" alt="" loading="lazy">` : ''}<h3>${e(c.name)}</h3><p>${e(c.body)}</p></article>`).join('');
  $('#news-section').hidden = !$('#articles').children.length;
  $('#promotion-list').innerHTML = state.promotions.map(p => `<div class="coupon-card"><b>${e(p.code)}</b><span>${e(p.name)}</span><small>Giảm ${p.percent}%, tối đa ${money(p.cap)} · Đơn từ ${money(p.minimum)} · Đến ${e(p.end)}</small></div>`).join('');
  $('#birthday-copy').textContent = state.settings.birthday_enabled ? `Sinh nhật bạn, Mây tặng ưu đãi ${state.settings.birthday_percent}%, tối đa ${money(state.settings.birthday_cap)} trong tháng sinh nhật.` : 'Ưu đãi sinh nhật đang tạm dừng. Mây sẽ cập nhật chương trình mới tại đây.';
  $('#gift-copy').textContent = state.settings.gift_enabled ? `Đơn từ ${money(state.settings.gift_threshold)} sau giảm giá nhận một combo mẫu thử, khi còn quà.` : 'Chương trình quà tặng đang tạm dừng. Ghé lại để xem những món quà mới nhé.';
}

export async function showProduct(identifier) {
  const p = state.products.find(p => p.id === identifier);
  if (!p) { toast('Sản phẩm không còn được bán.'); return; }
  const request = ++detailRequest;
  detailQuantity = 1;
  openModal(`<div class="detail"><div><div class="detail-art" style="--bg:${e(p.bg)}"><img id="detail-image" src="${e(imageFor(p))}" alt="${e(p.name)}"></div>
    ${p.images?.length > 1 ? `<div class="thumbnails">${p.images.map(url => `<button data-gallery="${e(url)}" aria-label="Xem ảnh"><img src="${e(url)}" alt=""></button>`).join('')}</div>` : ''}</div>
    <div><div class="brand">${e(p.brand)}</div><h2>${e(p.name)}</h2><div class="volume">${e(p.size)}</div><div class="prices"><span class="price">${money(p.price)}</span>${p.old > p.price ? `<del>${money(p.old)}</del>` : ''}</div>
    <p>${e(p.desc)}</p><b>Hướng dẫn sử dụng</b><p>${e(p.use)}</p><div class="stock">${p.stock ? 'Còn ' + p.stock + ' sản phẩm' : 'Tạm hết hàng'}</div>
    <div class="quantity"><button data-detail-qty="-1" aria-label="Giảm số lượng">${icon('minus')}</button><span id="detail-qty">1</span><button data-detail-qty="1" data-stock="${p.stock}" aria-label="Tăng số lượng">${icon('plus')}</button></div>
    <div class="detail-actions"><button class="secondary" data-detail-add="${e(p.id)}" ${p.stock ? '' : 'disabled'}>Thêm vào giỏ</button><button class="primary" data-buy="${e(p.id)}" ${p.stock ? '' : 'disabled'}>Mua ngay ${icon('arrow-up-right')}</button></div></div></div>
    <section class="reviews-section"><h3>Khách hàng chia sẻ</h3><div id="reviews-list" aria-live="polite">Đang tải đánh giá…</div>
    ${state.user ? `<details><summary>Viết đánh giá sau khi nhận hàng</summary><form id="review-form" data-id="${e(p.id)}" class="checkout-form"><label>Điểm đánh giá<select name="rating">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${n} sao</option>`).join('')}</select></label><label>Nhận xét<textarea name="comment" required minlength="5" maxlength="1000" rows="3"></textarea></label>${formError}<button class="primary">Gửi đánh giá</button></form></details>` : '<p>Đăng nhập để đánh giá sản phẩm đã mua.</p>'}</section>`);
  try {
    const { reviews } = await api(`/products/${encodeURIComponent(p.id)}/reviews`);
    if (request !== detailRequest || !$('#reviews-list')) return;
    $('#reviews-list').innerHTML = reviews.length ? reviews.map(r => `<article class="order"><b>${e(r.name)}</b><span class="rating"> ${'★'.repeat(r.rating)}</span><p>${e(r.comment)}</p></article>`).join('') : empty('Chưa có đánh giá. Hãy là người chia sẻ đầu tiên.');
  } catch (error) { if ($('#reviews-list')) $('#reviews-list').textContent = error.message; }
}

export const getDetailQuantity = () => detailQuantity;

function resetFilters() {
  Object.assign(filters, { category: 'all', query: '', brand: '', min: '', max: '', skin: '', collection: 'all', limit: 8 });
  ['search', 'brand-filter', 'skin-filter', 'min-price', 'max-price'].forEach(id => $('#' + id).value = '');
  renderCatalog();
}

export function bindCatalog() {
  document.addEventListener('catalog-updated', setupCatalog);
  document.addEventListener('account-updated', renderCatalog);
  document.addEventListener('click', event => {
    const b = event.target.closest('button,a'); if (!b) return;
    if (b.dataset.category || b.dataset.filter || b.dataset.nav) {
      filters.category = b.dataset.category || b.dataset.filter || b.dataset.nav;
      filters.collection = 'all'; filters.limit = 8; renderCatalog();
      if (!b.dataset.filter) $('#products').scrollIntoView({ behavior: 'smooth' });
    }
    if (b.dataset.collection) {
      if (b.dataset.collection === 'favorites' && !requireLogin()) return;
      filters.collection = b.dataset.collection; filters.limit = 8; renderCatalog();
    }
    if (b.dataset.product) {
      if (location.hash === '#product/' + b.dataset.product) showProduct(b.dataset.product);
      else location.hash = 'product/' + b.dataset.product;
    }
    if (b.dataset.gallery) $('#detail-image').src = b.dataset.gallery;
    if (b.dataset.detailQty) {
      detailQuantity = Math.max(1, Math.min(Number(b.dataset.stock || 99), 99, detailQuantity + Number(b.dataset.detailQty)));
      $('#detail-qty').textContent = detailQuantity;
    }
    if (b.dataset.favorite && requireLogin()) action(b, async () => {
      const result = await api('/favorites/' + encodeURIComponent(b.dataset.favorite), 'PUT', { active: !state.favorites.includes(b.dataset.favorite) });
      state.favorites = result.items; renderCatalog(); toast('Đã cập nhật danh sách yêu thích.');
    });
    if (b.id === 'load-more') { filters.limit += 8; renderCatalog(); }
    if (b.id === 'reset-search' || b.id === 'all-link') resetFilters();
  });
  $('#search-form').addEventListener('submit', event => { event.preventDefault(); $('#products').scrollIntoView({ behavior: 'smooth' }); });
  $('#search').addEventListener('input', event => { filters.query = event.target.value; filters.limit = 8; renderCatalog(); });
  for (const [id, key] of [['brand-filter', 'brand'], ['skin-filter', 'skin'], ['min-price', 'min'], ['max-price', 'max']]) {
    $('#' + id).addEventListener('input', event => { filters[key] = event.target.value; filters.limit = 8; renderCatalog(); });
  }
  $('#sort').addEventListener('change', renderCatalog);
  document.addEventListener('submit', event => {
    if (event.target.id !== 'review-form') return;
    event.preventDefault();
    const form = event.target;
    action(form.querySelector('button'), async () => {
      const result = await api(`/products/${encodeURIComponent(form.dataset.id)}/reviews`, 'POST', formData(form));
      toast(result.message); form.reset();
    });
  });
}
