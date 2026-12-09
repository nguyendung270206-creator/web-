// Small, linked examples for presenting the local student project.
export const suppliers = [
  { name: 'Nhà cung cấp Hoa Hồng', phone: '0900000101', email: 'hoahong@example.com', address: 'Địa chỉ minh họa 01, Hà Nội' },
  { name: 'Nhà cung cấp Nắng Mai', phone: '0900000102', email: 'nangmai@example.com', address: 'Địa chỉ minh họa 02, Đà Nẵng' },
  { name: 'Nhà cung cấp Mộc Miên', phone: '0900000103', email: 'mocmien@example.com', address: 'Địa chỉ minh họa 03, TP. Hồ Chí Minh' }
];

export const warehouses = [
  { _id: 'main', name: 'Kho chính', address: '' },
  { _id: 'demo-warehouse-1', name: 'Kho đóng gói', address: 'Khu đóng gói minh họa' },
  { _id: 'demo-warehouse-2', name: 'Kho cửa hàng', address: 'Quầy hàng minh họa' }
];

export const promotions = [
  { code: 'MAY10', name: 'Chút xinh đầu ngày', percent: 10, cap: 50000, minimum: 100000, limit: 100 },
  { code: 'YEU15', name: 'Thêm một chút yêu', percent: 15, cap: 80000, minimum: 300000, limit: 100 },
  { code: 'QUANHO20', name: 'Quà nhỏ nhà Mây', percent: 20, cap: 100000, minimum: 500000, limit: 100 }
];

export const banners = [
  { name: 'Tháng của những điều xinh', body: 'Dùng mã MAY10 cho đơn từ 100.000đ. Một chút chăm sóc, thật nhiều yêu thương.' },
  { name: 'Mây gói quà cùng bạn', body: 'Đơn từ 100.000đ sau giảm giá được kèm combo mẫu thử khi còn quà.' },
  { name: 'Sinh nhật thật dịu dàng', body: 'Lưu ngày sinh trong hồ sơ và dùng mã SINHNHAT trong tháng sinh nhật của bạn.' }
];

export const articles = [
  { name: 'Một góc chăm sóc da mỗi tối', body: 'Bắt đầu bằng làm sạch dịu nhẹ, tiếp đến dưỡng ẩm theo nhu cầu của da. Đọc hướng dẫn sử dụng trên từng sản phẩm trước khi thêm vào chu trình.' },
  { name: 'Chọn sắc son cho ngày nhiều niềm vui', body: 'Thử một lớp mỏng ở lòng môi rồi tán nhẹ ra ngoài. Màu hồng đất là một gợi ý để bạn khám phá phong cách riêng.' },
  { name: 'Gói một món quà thật có tâm', body: 'Chọn món phù hợp với sở thích của người nhận, kèm một lời nhắn nhỏ. Bạn có thể gửi ghi chú cho cửa hàng ở bước đặt hàng.' }
];

export const reviews = [
  'Bao bì xinh, sản phẩm được đóng gói cẩn thận. Mình rất hài lòng.',
  'Màu sắc dễ dùng, cửa hàng giao đủ hàng và có quà nhỏ rất dễ thương.',
  'Thông tin sản phẩm rõ ràng, trải nghiệm đặt hàng thuận tiện.'
];

export const support = [
  { message: 'Mây tư vấn giúp mình cách chọn sản phẩm phù hợp với da nhé.', status: 'open', response: '' },
  { message: 'Mình muốn hỏi cách sử dụng mã giảm giá khi đặt đơn hàng.', status: 'answered', response: 'Bạn nhập mã ở giỏ hàng và nhấn Áp dụng. Tổng tiền sẽ cập nhật trước khi đặt.' },
  { message: 'Cho mình hỏi đơn hàng đã được xác nhận thì theo dõi ở đâu?', status: 'answered', response: 'Bạn mở mục Đơn hàng để xem trạng thái và lịch sử xử lý nhé.' }
];
