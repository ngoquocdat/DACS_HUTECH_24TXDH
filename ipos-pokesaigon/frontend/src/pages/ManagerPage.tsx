import { useCallback, useEffect, useState } from "react";
import Nav from "../components/Nav";
import { getManagerAnalytics, askCopilot, type CopilotResponse, type ManagerAnalytics } from "../services/orderApi";
import { formatPrice } from "../constants/menu";

const fmt = (n: number) => n.toLocaleString("vi-VN");
export default function ManagerPage() {
  const [data, setData] = useState<ManagerAnalytics | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copilotQuestion,setCopilotQuestion] = useState("Doanh thu hiện tại là bao nhiêu?");
  const [copilotResult,setCopilotResult] = useState<CopilotResponse|null>(null);
  const [copilotBusy,setCopilotBusy] = useState(false);
  const [copilotError,setCopilotError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setData(await getManagerAnalytics()); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Không tải được thống kê"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  async function submitCopilot(e:React.FormEvent) {
    e.preventDefault(); setCopilotBusy(true); setCopilotError("");
    try {setCopilotResult(await askCopilot(copilotQuestion));}
    catch(e){setCopilotError(e instanceof Error?e.message:"Copilot không khả dụng");}
    finally{setCopilotBusy(false);}
  }
  const cards = data ? [
    ["Tổng đơn hàng", fmt(data.totalOrders)],
    ["Đơn đã thanh toán", fmt(data.paidOrders)],
    ["Doanh thu đã thanh toán", formatPrice(data.revenueVnd)],
    ["Giá trị đơn trung bình", formatPrice(data.averagePaidOrderVnd)],
    ["Đơn đã hủy", fmt(data.cancelledOrders)],
    ["Chế biến trung bình", data.averagePreparationMinutes === null ? "Chưa có dữ liệu" : `${data.averagePreparationMinutes} phút`],
    ["Giờ cao điểm (UTC)", data.peakOrderHourUtc ?? "Chưa có dữ liệu"],
  ] : [];
  return <><Nav /><main className="page-wide">
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
      <div><h1>Manager Dashboard</h1><p className="subtitle">Thống kê thực tế từ đơn hàng đã thanh toán, đơn vị VND</p></div>
      <button type="button" className="btn btn-outline btn-sm" disabled={loading} onClick={() => void refresh()}>
        {loading ? "Đang tải..." : "Làm mới"}
      </button>
    </header>
    {error && <p role="alert" className="alert alert-error">{error}</p>}
    {!data && !error && <p>Đang tải thống kê...</p>}
    {data && <>
      <section aria-label="Chỉ số tổng quan" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:14,marginBottom:24}}>
        {cards.map(([title,value]) => <article key={title} className="card" style={{margin:0,padding:20}}>
          <p className="text-muted text-sm">{title}</p><h2 style={{marginTop:9,marginBottom:0}}>{value}</h2>
        </article>)}
      </section>
      <section className="card">
        <h2>Trạng thái đơn hàng</h2>
        <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
          {Object.entries(data.statusCounts).map(([status,count]) => <p key={status} className="badge" style={{background:"var(--gray-100)",padding:12}}>{status}: {count}</p>)}
        </div>
      </section>
      <section className="card">
        <h2>Doanh thu theo ngày (UTC)</h2>
        {data.salesByDay.length===0 ? <p>Chưa có đơn đã thanh toán.</p> :
          <div style={{overflowX:"auto"}}><table style={{width:"100%",textAlign:"left",borderCollapse:"collapse"}}>
          <thead><tr><th>Ngày</th><th>Đơn thanh toán</th><th>Doanh thu (VND)</th></tr></thead>
          <tbody>{data.salesByDay.map(d=><tr key={d.date}><td>{d.date}</td><td>{fmt(d.paidOrders)}</td><td>{formatPrice(d.revenueVnd)}</td></tr>)}</tbody>
          </table></div>}
      </section>
      <section className="card">
        <h2>Top protein bán chạy (theo số lượng đã thanh toán)</h2>
        {data.topProteins.length===0 ? <p>Chưa có dữ liệu.</p> :
        <ol style={{paddingLeft:24}}>{data.topProteins.map(x=><li key={x.id}>{x.id}: {fmt(x.quantity)} phần</li>)}</ol>}
      </section>
      <section className="card">
        <h2>Restaurant Copilot — Chỉ đọc</h2>
        <p className="subtitle">AI chỉ lựa chọn công cụ phân tích; mọi chỉ số được tính từ backend. Không thể thay đổi trạng thái hay thanh toán.</p>
        <form onSubmit={e=>void submitCopilot(e)}>
          <label htmlFor="copilot-question">Câu hỏi quản lý</label>
          <textarea id="copilot-question" value={copilotQuestion} maxLength={300} rows={2} onChange={e=>setCopilotQuestion(e.target.value)} />
          <button className="btn btn-primary" style={{marginTop:12}} type="submit" disabled={copilotBusy||copilotQuestion.trim().length<5}>
            {copilotBusy?"Đang phân tích...":"Hỏi Copilot"}
          </button>
        </form>
        {copilotError && <p role="alert" className="alert alert-error">{copilotError}</p>}
        {copilotResult && <div style={{marginTop:18}} aria-live="polite">
          <p><strong>{copilotResult.answer}</strong></p>
          <p className="text-sm text-muted">Công cụ: {copilotResult.tool} · {copilotResult.engine==="bedrock-nova-lite"?"Bedrock Nova Lite":"Quy tắc dự phòng"}</p>
          {copilotResult.usage && <p className="text-sm text-muted">Tokens: {copilotResult.usage.inputTokens}/{copilotResult.usage.outputTokens} · {copilotResult.usage.latencyMs}ms</p>}
        </div>}
      </section>
      <p className="text-sm text-muted">Dữ liệu tổng hợp theo toàn bộ đơn hàng hiện có. Với lưu lượng lớn, cần chuyển sang chỉ mục và tổng hợp định kỳ.</p>
    </>}
  </main></>;
}
