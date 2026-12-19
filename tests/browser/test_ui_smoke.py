"""Browser smoke tests with Playwright against mocked API responses.

No AWS, Bedrock, DynamoDB or real Cognito credentials. A synthetic, unsigned
JWT is used ONLY for frontend route rendering, never to test backend security.
The test reads the public staff client ID from frontend/.env.local so the
frontend can exercise its client-ID check; API requests are intercepted by path.
"""
import base64
import json
import time
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright, expect

ORIGIN="http://localhost:5173"
LEGACY_ORIGIN="http://127.0.0.1:5173"
MENU={
 "baseBowlPriceVnd":89000,
 "bases":{"white_rice":{"name":"Cơm trắng","price":0},"brown_rice":{"name":"Gạo lức","price":5000}},
 "proteins":{"salmon":{"name":"Salmon","price":45000},"tuna":{"name":"Tuna","price":40000}},
 "toppings":{"avocado":{"name":"Avocado","price":15000},"corn":{"name":"Corn","price":5000}},
 "sauces":{"soy_sauce":{"name":"Soy Sauce","price":0},"spicy_mayo":{"name":"Spicy Mayo","price":0}},
 "drinks":{"water":{"name":"Water","price":10000},"tea":{"name":"Tea","price":12000}},
}
def order(name,status,payment,amount):
    return {"orderId":name,"tableNumber":"A01","customerPhone":"0900000000","items":[],
      "status":status,"paymentStatus":payment,"totalAmount":amount,
      "createdAt":"2026-12-03T08:00:00Z","updatedAt":"2026-12-03T08:00:00Z"}

ORDERS=[order("ORD-PENDING","PENDING","UNPAID",130000),
        order("ORD-READY","READY","UNPAID",134000)]
ANALYTICS={"totalOrders":2,"paidOrders":1,"cancelledOrders":0,"revenueVnd":150000,
 "averagePaidOrderVnd":150000,"statusCounts":{"PENDING":1,"PREPARING":0,"READY":0,"PAID":1,"CANCELLED":0},
 "topProteins":[{"id":"salmon","quantity":2}],"salesByDay":[{"date":"2026-12-03","revenueVnd":150000,"paidOrders":1}]}

def staff_client_id():
    env_file=Path(__file__).resolve().parents[2]/"ipos-pokesaigon"/"frontend"/".env.local"
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            key,separator,value=line.partition("=")
            if separator and key.strip()=="VITE_COGNITO_CLIENT_ID":
                client_id=value.strip().strip("\"'")
                if client_id:
                    return client_id
    raise RuntimeError("Set VITE_COGNITO_CLIENT_ID in ipos-pokesaigon/frontend/.env.local")

def jwt(groups, client_id):
    claims={"sub":"test-ui-user","exp":int(time.time())+3600,"token_use":"access","client_id":client_id,
            "cognito:groups":groups}
    enc=lambda obj:base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip("=")
    return enc({"alg":"none","typ":"JWT"})+"."+enc(claims)+".test-only"

def with_user(browser,roles):
    context=browser.new_context()
    token=jwt(roles,staff_client_id())
    context.add_init_script(script=(
      "sessionStorage.setItem('thesis-auth-provider','staff');"
      f"sessionStorage.setItem('thesis-auth-access-token',{json.dumps(token)});"
    ))
    context.route("**/*", mock_route)
    return context,context.new_page()

def mock_route(route):
    req=route.request
    parsed=urlparse(req.url)
    if parsed.path not in {
      "/menu","/orders","/manager/analytics","/recommendations/ai",
      "/recommendations/candidates","/knowledge/ask","/manager/copilot"}:
        route.continue_()
        return
    if parsed.path=="/menu": payload=MENU
    elif parsed.path=="/orders": payload={"items":ORDERS}
    elif parsed.path=="/manager/analytics": payload=ANALYTICS
    elif parsed.path=="/recommendations/ai":
        payload={"engine":"deterministic-fallback","explanation":"Kết quả backend đúng ngân sách.",
          "choice":{"selection":{"base":"white_rice","protein":"salmon","toppings":[],
             "sauce":"soy_sauce","drink":"water","quantity":1},
            "totalAmountVnd":144000,"reason":"Đúng ngân sách"},"usage":None}
    elif parsed.path=="/recommendations/candidates": payload={"items":[],"engine":"deterministic-v1"}
    elif parsed.path=="/manager/copilot":
        payload={"engine":"bedrock-nova-lite","tool":"getRevenueSummary","answer":"Có 1 đơn đã thanh toán.",
                 "data":{"paidOrders":1,"revenueVnd":150000},"usage":{"inputTokens":10,"outputTokens":6,"latencyMs":23}}
    elif parsed.path=="/knowledge/ask":
        payload={"engine":"retrieval-only","answer":"[menu-proteins] Salmon phụ thu 45000 VND.",
          "evidence":[{"sourceId":"menu-proteins","title":"Protein","excerpt":"Salmon phụ thu 45000 VND."}],"usage":None}
    else: payload={}
    route.fulfill(status=200, content_type="application/json", body=json.dumps(payload,ensure_ascii=False))

def main():
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        try:
            origin_context=browser.new_context()
            origin_page=origin_context.new_page()
            origin_page.goto(
              LEGACY_ORIGIN+"/login/customer?next=%2Forder&source=legacy#otp",
              wait_until="commit",
            )
            expect(origin_page).to_have_url(
              ORIGIN+"/login/customer?next=%2Forder&source=legacy#otp",
            )
            expect(origin_page.get_by_role("heading",name="Khách hàng")).to_be_visible()
            assert origin_page.evaluate("sessionStorage.getItem('thesis-auth-state')") is None
            origin_context.close()
            print("PASS 127.0.0.1 canonicalizes to localhost before OAuth state creation")

            # Public entry starts with Cognito sign-in, not the Order wizard.
            guest=browser.new_context()
            guest_page=guest.new_page()
            guest_page.goto(ORIGIN+"/")
            expect(guest_page.get_by_role("heading",name="Đăng nhập")).to_be_visible()
            expect(guest_page.locator('a[href="/login/customer"]')).to_be_visible()
            assert guest_page.url.endswith("/login"), guest_page.url
            guest_page.goto(ORIGIN+"/order")
            expect(guest_page.get_by_role("heading",name="Đăng nhập")).to_be_visible()
            expect(guest_page.locator('a[href="/login/customer"]')).to_be_visible()
            assert "/login?next=%2Forder" in guest_page.url, guest_page.url
            guest.close()
            print("PASS public entry redirects to Cognito login and protects Order")

            context,page=with_user(browser,[])
            page.goto(ORIGIN+"/order")
            expect(page.get_by_text("Thông tin khách hàng")).to_be_visible()
            page.locator('input[type="text"]').first.fill("A01")
            page.locator('input[type="tel"]').first.fill("0901234567")
            page.get_by_role("button",name="Tiếp theo").click()
            expect(page.get_by_text("Cơm trắng")).to_be_visible()
            page.goto(ORIGIN+"/manager")
            expect(page.get_by_text("403")).to_be_visible()
            page.goto(ORIGIN+"/knowledge")
            expect(page.get_by_text("Trợ lý kiến thức nhà hàng")).to_be_visible()
            page.get_by_role("button",name="Tra cứu").click()
            expect(page.get_by_text("[menu-proteins] Protein")).to_be_visible()
            page.goto(ORIGIN+"/recommend")
            page.get_by_role("button",name="Gợi ý bằng AI").click()
            expect(page.get_by_text("AI chưa khả dụng – sử dụng quy tắc an toàn")).to_be_visible()
            context.close()
            print("PASS customer order menu, forbidden manager, knowledge and recommendation fallback")

            context,page=with_user(browser,["KITCHEN"])
            page.goto(ORIGIN+"/kitchen")
            expect(page.get_by_text("Kitchen Board")).to_be_visible()
            context.close()
            print("PASS kitchen role page")

            context,page=with_user(browser,["CASHIER"])
            page.goto(ORIGIN+"/cashier")
            page.get_by_role("searchbox").fill("A01")
            page.get_by_role("button",name="Tìm",exact=True).click()
            expect(page.locator(".order-card")).to_have_count(2)
            expect(page.get_by_role("button",name="Thanh toán")).to_have_count(1)
            context.close()
            print("PASS cashier payment button only READY")

            context,page=with_user(browser,["MANAGER"])
            page.goto(ORIGIN+"/manager")
            expect(page.get_by_text("Manager Dashboard")).to_be_visible()
            expect(page.get_by_text("150.000").first).to_be_visible()
            page.get_by_role("button",name="Hỏi Copilot").click()
            expect(page.get_by_text("Có 1 đơn đã thanh toán.")).to_be_visible()
            context.close()
            print("PASS manager KPIs and Copilot")

        finally:
            browser.close()

if __name__=="__main__":
    main()
