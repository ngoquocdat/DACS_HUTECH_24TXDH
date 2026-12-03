import { useState } from "react";
import Nav from "../components/Nav";
import { getCandidates, getAiRecommendation, type AiRecommendation, type MenuCandidate } from "../services/orderApi";
import { formatPrice } from "../constants/menu";

export default function RecommendationPage() {
  const [budget, setBudget] = useState(160000);
  const [protein, setProtein] = useState("");
  const [avoidSpicy, setAvoidSpicy] = useState(true);
  const [results, setResults] = useState<MenuCandidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [prompt, setPrompt] = useState("Tôi muốn poke nhiều protein, dưới ngân sách và không cay.");
  const [aiResult,setAiResult] = useState<AiRecommendation|null>(null);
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
  async function askAi() {
    setLoading(true);setError("");setAiResult(null);
    try {
      const value=await getAiRecommendation({prompt,maxBudgetVnd:budget,protein:protein||undefined,avoidSpicy});
      setAiResult(value);
    }catch(e){setError(e instanceof Error?e.message:"AI không khả dụng");}
    finally{setLoading(false);}
  }
  return <><Nav /><main className="page">
    <h1>Gợi ý món theo ngân sách</h1>
    <p className="subtitle">Gợi ý an toàn: Bedrock Nova Lite chỉ chọn từ các món có thật và giá do backend tính. Nếu AI không khả dụng, hệ thống trả kết quả deterministic.</p>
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
      <div className="form-group"><label htmlFor="ai-prompt">Yêu cầu của bạn</label>
        <textarea id="ai-prompt" value={prompt} maxLength={400} rows={3} onChange={e=>setPrompt(e.target.value)} />
      </div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
        <button className="btn btn-primary" disabled={loading} type="submit">{loading?"Đang xử lý...":"Lọc theo quy tắc"}</button>
        <button className="btn btn-success" disabled={loading||prompt.trim().length<3}
          type="button" onClick={()=>void askAi()}>Gợi ý bằng AI</button>
      </div>
    </form>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {aiResult && <article className="card" aria-live="polite">
      <h2>Kết quả gợi ý</h2>
      <p className="text-sm text-muted">{aiResult.engine==="bedrock-nova-lite"?"Được Nova Lite chọn, backend đã kiểm tra":"AI chưa khả dụng – sử dụng quy tắc an toàn"}</p>
      <p style={{marginTop:12}}>{aiResult.explanation}</p>
      {aiResult.choice && <p style={{marginTop:12}}><strong>{aiResult.choice.selection.protein} / {aiResult.choice.selection.base} — {formatPrice(aiResult.choice.totalAmountVnd)}</strong></p>}
      {aiResult.usage && <p className="text-sm text-muted">Tokens: {aiResult.usage.inputTokens} vào / {aiResult.usage.outputTokens} ra · {aiResult.usage.latencyMs}ms</p>}
    </article>}
    {results && (results.length===0 ? <p>Không có lựa chọn phù hợp ngân sách. Hãy tăng ngân sách.</p> :
      <section aria-label="Các món được đề xuất">{results.map((r,i)=><article className="card" key={i}>
        <h2>{r.selection.protein} / {r.selection.base}</h2>
        <p>{r.reason}</p><p style={{marginTop:12}}><strong>{formatPrice(r.totalAmountVnd)}</strong></p>
        <p className="text-sm text-muted">Sốt: {r.selection.sauce} · Nước: {r.selection.drink}</p>
      </article>)}</section>)}
  </main></>;
}
