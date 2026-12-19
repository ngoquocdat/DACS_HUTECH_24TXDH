import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import OrderPage from "../src/pages/OrderPage";
import { customerPhone } from "./session";
import "../src/index.css";

function CustomerDemo() {
  const [phone, setPhone] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [challenge]);
  if (customerPhone()) return <OrderPage demo />;
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.until - now) / 1000)) : 0;
  function issue() {
    const number = phone.replace(/[ .-]/g, "").replace(/^(?:\+84|84)/, "0");
    if (!/^0[35789]\d{8}$/.test(number)) {
      setMessage("Nhập số di động Việt Nam hợp lệ, ví dụ 0901234567.");
      return;
    }
    const code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
    setNow(Date.now());
    setChallenge({ number, code, until: Date.now() + 60000, attempts: 3 });
    setInput("");
    setMessage("");
  }
  function submit(event) {
    event.preventDefault();
    if (!challenge) return issue();
    if (Date.now() >= challenge.until || !challenge.attempts) return setNow(Date.now());
    if (input !== challenge.code) {
      const attempts = challenge.attempts - 1;
      setChallenge({ ...challenge, attempts });
      setInput("");
      setMessage(attempts ? "Mã không đúng. Còn " + attempts + " lần thử." : "");
      return;
    }
    sessionStorage.setItem("ipos.demo.phone", challenge.number);
    location.replace("/order");
  }
  const locked = challenge && (!remaining || !challenge.attempts);
  return <main className="login-page"><div className="login-shell">
    <header className="login-brandbar"><strong>iPOS</strong> Pokesaigon · Demo khách hàng</header>
    <div className="login-photo"><img src="/images/vegetable-bowl.jpg" alt="Poke bowl"/>
      <div className="login-wordmark"><span>Poke bowl</span></div></div>
    <section className="login-panel">
      <h1>{challenge ? "Xác nhận OTP" : "Khách hàng"}</h1>
      <p>{challenge ? "Xác nhận số " + challenge.number : "Dùng số mẫu 0901234567. Mã OTP sẽ hiển thị tại đây, không gửi SMS."}</p>
      <form className="login-form" onSubmit={submit}>
        {!challenge ? <div className="form-group"><label htmlFor="phone">Số điện thoại</label>
          <input id="phone" type="tel" required placeholder="0901234567" value={phone} onChange={e=>setPhone(e.target.value)}/></div> :
          <div className="form-group">
            <p role="status" className="alert alert-info">{locked ? (!remaining ? "Mã đã hết hạn." : "Đã hết lượt thử.") :
              <>OTP mô phỏng <strong style={{letterSpacing:3}}>{challenge.code}</strong> · {remaining}s</>}</p>
            <label htmlFor="otp">Mã xác nhận</label>
            <input id="otp" autoFocus required inputMode="numeric" maxLength={6} disabled={locked} value={input} onChange={e=>setInput(e.target.value.replace(/\D/g,""))}/>
          </div>}
        {message && <p role="alert" className="alert alert-error">{message}</p>}
        <button disabled={locked} className="btn btn-primary login-action">{challenge ? "Xác nhận và đặt món" : "Nhận mã OTP mô phỏng"}</button>
        {challenge && <div style={{display:"flex",justifyContent:"space-between"}}>
          <button type="button" className="btn" onClick={()=>{setChallenge(null);setMessage("")}}>Đổi số</button>
          <button type="button" className="btn" onClick={issue}>Cấp mã mới</button></div>}
      </form>
    </section>
  </div></main>;
}
history.replaceState(null, "", customerPhone() ? "/order" : "/login/customer");
createRoot(document.getElementById("root")).render(<CustomerDemo />);
