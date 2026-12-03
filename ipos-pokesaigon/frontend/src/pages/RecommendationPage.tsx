import { useState } from "react";
import Nav from "../components/Nav";
import { getCandidates, type MenuCandidate } from "../services/orderApi";
import { formatPrice } from "../constants/menu";

export default function RecommendationPage() {
  const [budget, setBudget] = useState(160000);
  const [protein, setProtein] = useState("");
  const [avoidSpicy, setAvoidSpicy] = useState(true);
  const [results, setResults] = useState<MenuCandidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res=await getCandidates({maxBudgetVnd:budget,protein: protein || undefined, avoidSpicy});
      setResults(res.items);setError("");
    } catch(e) {setError(e instanceof Error ? e.message : "Không thể gợi ý món");}
    finally {setLoading(false);}
  }
  return <><Nav /><main className="page">
    <h1>Gợi ý món theo ngân sách</h1>
    <p className="subtitle">Phiên bản lọc theo quy tắc – giá và ID món do backend xác định, chưa sử dụng AI.</p>
    <form className="card" onSubmit={e=>void submit(e)}>
      <div className="form-group"><label htmlFor="budget">Ngân sách tối đa (VND)</label>
      <input id="budget" type="number" min={99000} max={1000000} step={1000} value={budget}
        onChange={e=>setBudget(Number(e.target.value))}/></div>
      <div className="form-group"><label htmlFor="protein">Loại protein</label>
      <select id="protein" value={protein} onChange={e=>setProtein(e.target.value)}>
        <option value="">Bất kỳ</option><option value="salmon">Salmon</option><option value="tuna">Tuna</option>
      </select></div>
      <div className="form-group"><label>
        <input type="checkbox" checked={avoidSpicy} onChange={e=>setAvoidSpicy(e.target.checked)}/> Không chọn sốt cay
      </label></div>
      <button className="btn btn-primary" disabled={loading} type="submit">{loading?"Đang tính...":"Xem gợi ý"}</button>
    </form>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {results && (results.length===0 ? <p>Không có lựa chọn phù hợp ngân sách. Hãy tăng ngân sách.</p> :
      <section aria-label="Các món được đề xuất">{results.map((r,i)=><article className="card" key={i}>
        <h2>{r.selection.protein} / {r.selection.base}</h2>
        <p>{r.reason}</p><p style={{marginTop:12}}><strong>{formatPrice(r.totalAmountVnd)}</strong></p>
        <p className="text-sm text-muted">Sốt: {r.selection.sauce} · Nước: {r.selection.drink}</p>
      </article>)}</section>)}
  </main></>;
}
