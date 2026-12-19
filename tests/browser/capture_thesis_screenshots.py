"""Capture real React/Vite UI through Chromium with simulated API responses.

IMPORTANT: THESE ARE LOCAL/MOCK SCREENSHOTS, NOT PROOF OF LIVE AWS, COGNITO,
BEDROCK OR PUBLIC DEPLOYMENT. A visible mock-data watermark is included.
"""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from test_ui_smoke import with_user, mock_route, ORIGIN, jwt

OUT=Path(os.environ.get("THESIS_SCREENSHOT_DIR","thesis-screenshots"))
OUT.mkdir(parents=True, exist_ok=True)
MANIFEST=[]

def screenshot(page, filename, description):
    page.evaluate("""() => {
      if (document.getElementById('thesis-demo-badge')) return;
      const label=document.createElement('div');
      label.id='thesis-demo-badge';
      label.textContent='LOCAL DEMO · MOCK DATA · NOT AWS EVIDENCE';
      label.style.cssText='position:fixed;bottom:12px;right:12px;z-index:2147483647;'+
        'padding:7px 11px;background:rgba(17,24,39,.86);color:white;border-radius:6px;'+
        'font:600 12px Arial,sans-serif;letter-spacing:.2px;pointer-events:none';
      document.body.appendChild(label);
    }""")
    page.screenshot(path=str(OUT/filename), animations="disabled", full_page=True)
    MANIFEST.append({"file":filename,"caption":description,"environment":"GitHub Actions / Vite local / mock API"})
    print("CAPTURED",filename,flush=True)

def scene(browser,groups,viewport=None):
    context,page=with_user(browser,groups)
    if viewport: page.set_viewport_size(viewport)
    else: page.set_viewport_size({"width":1440,"height":900})
    return context,page

def order_create_handler(route):
    if route.request.method=="POST":
        route.fulfill(status=201,content_type="application/json",
                      body=json.dumps({"orderId":"DEMO-2026-001","status":"PENDING"}))
    else: route.fallback()

def main():
    with sync_playwright() as p:
      browser=p.chromium.launch(headless=True)
      try:
        login_context=browser.new_context(viewport={"width":1440,"height":900})
        login_page=login_context.new_page()
        login_page.goto(ORIGIN+"/login",wait_until="networkidle")
        expect(login_page.get_by_text("iPOS Pokesaigon")).to_be_visible()
        screenshot(login_page,"01_Login.png","Màn hình đăng nhập ứng dụng iPOS")
        login_context.close()

        context,page=scene(browser,[])
        context.route("**/orders",order_create_handler)
        page.goto(ORIGIN+"/order",wait_until="networkidle")
        expect(page.get_by_text("Thông tin khách hàng")).to_be_visible()
        screenshot(page,"02_Order_ThongTin.png","Khách hàng nhập thông tin đặt món")
        page.locator('input[type="text"]').first.fill("A01")
        page.locator('input[type="tel"]').first.fill("0900000000")
        page.get_by_role("button",name="Tiếp theo").click()
        expect(page.get_by_text("Cơm trắng")).to_be_visible()
        screenshot(page,"03_Order_ChonBase.png","Chọn base từ menu do backend cung cấp")
        page.locator(".option-card").filter(has_text="Cơm trắng").first.click()
        page.get_by_role("button",name="Tiếp theo").click()
        expect(page.get_by_text("Salmon")).to_be_visible()
        screenshot(page,"04_Order_ChonProtein.png","Chọn protein trong quy trình đặt món")
        page.locator(".option-card").filter(has_text="Salmon").first.click()
        page.get_by_role("button",name="Tiếp theo").click()
        page.get_by_role("button",name="Tiếp theo").click()
        page.locator(".option-card").filter(has_text="Soy Sauce").first.click()
        page.get_by_role("button",name="Tiếp theo").click()
        page.locator(".option-card").filter(has_text="Water").first.click()
        page.get_by_role("button",name="Tiếp theo").click()
        expect(page.get_by_text("Xem lại order")).to_be_visible()
        screenshot(page,"05_Order_Review.png","Kiểm tra đơn hàng, thành phần và tổng tiền")
        page.get_by_role("button",name="Xác nhận order").click()
        expect(page.get_by_text("Order đã được gửi!")).to_be_visible()
        screenshot(page,"06_Order_ThanhCong.png","Thông báo đơn hàng được tạo thành công ở mock API")
        context.close()

        context,page=scene(browser,["KITCHEN"])
        page.goto(ORIGIN+"/kitchen",wait_until="networkidle")
        expect(page.get_by_text("Kitchen Board")).to_be_visible()
        screenshot(page,"07_Kitchen_Board.png","Màn hình quản lý đơn tại bếp")
        context.close()

        context,page=scene(browser,["CASHIER"])
        page.goto(ORIGIN+"/cashier",wait_until="networkidle")
        page.get_by_role("searchbox").fill("A01")
        page.get_by_role("button",name="Tìm",exact=True).click()
        expect(page.locator(".order-card")).to_have_count(2)
        screenshot(page,"08_Cashier_ThanhToan.png","Thu ngân tra cứu và xác nhận đơn đủ điều kiện thanh toán")
        context.close()

        context,page=scene(browser,["MANAGER"])
        page.goto(ORIGIN+"/manager",wait_until="networkidle")
        expect(page.get_by_text("Manager Dashboard")).to_be_visible()
        screenshot(page,"09_Manager_Dashboard.png","Bảng điều khiển doanh thu và KPI quản lý")
        page.get_by_role("button",name="Hỏi Copilot").click()
        expect(page.get_by_text("Có 1 đơn đã thanh toán.")).to_be_visible()
        screenshot(page,"10_Manager_Copilot.png","Manager Copilot gọi công cụ thống kê chỉ đọc (mock response)")
        context.close()

        context,page=scene(browser,[])
        page.goto(ORIGIN+"/recommend",wait_until="networkidle")
        expect(page.get_by_text("Gợi ý món theo ngân sách")).to_be_visible()
        page.get_by_role("button",name="Gợi ý bằng AI").click()
        expect(page.get_by_text("AI chưa khả dụng – sử dụng quy tắc an toàn")).to_be_visible()
        screenshot(page,"11_Recommendation.png","Gợi ý món theo ngân sách với kết quả fallback mô phỏng")
        page.goto(ORIGIN+"/knowledge",wait_until="networkidle")
        page.get_by_role("button",name="Tra cứu").click()
        expect(page.get_by_text("[menu-proteins] Protein")).to_be_visible()
        screenshot(page,"12_Knowledge_Assistant.png","Trợ lý kiến thức hiển thị trích dẫn nguồn")
        page.goto(ORIGIN+"/manager",wait_until="networkidle")
        expect(page.get_by_text("403")).to_be_visible()
        screenshot(page,"13_RBAC_Forbidden.png","Frontend chặn người dùng không có quyền Manager")
        context.close()

        context,page=scene(browser,[],{"width":390,"height":844})
        page.goto(ORIGIN+"/order",wait_until="networkidle")
        expect(page.get_by_text("Thông tin khách hàng")).to_be_visible()
        screenshot(page,"14_Mobile_Order.png","Giao diện đặt món trên màn hình điện thoại")
        context.close()
      finally: browser.close()

    (OUT/"MANIFEST.json").write_text(json.dumps(MANIFEST,ensure_ascii=False,indent=2),encoding="utf-8")
    captions=["DANH SÁCH SCREENSHOT ĐỒ ÁN CHUYÊN NGÀNH","",
      "Nguồn: GitHub Actions chạy React/Vite trong Chromium / Playwright.",
      "Dữ liệu và JWT phía frontend được mô phỏng; đây KHÔNG phải minh chứng AWS/Cognito/Bedrock đang hoạt động thực tế.",""]
    captions += [f"{x['file']}: {x['caption']}" for x in MANIFEST]
    (OUT/"README_VI.txt").write_text("\n".join(captions)+"\n",encoding="utf-8")
    print(f"CAPTURE COMPLETE: {len(MANIFEST)} PNG files",flush=True)

if __name__=="__main__": main()
