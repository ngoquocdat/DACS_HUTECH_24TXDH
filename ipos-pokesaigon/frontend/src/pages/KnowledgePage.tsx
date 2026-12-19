import { useState } from "react";
import Nav from "../components/Nav";
import { askKnowledge, type KnowledgeResponse } from "../services/orderApi";

export default function KnowledgePage() {
  const [question,setQuestion]=useState("Poke bowl có những loại protein nào?");
  const [result,setResult]=useState<KnowledgeResponse|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setError("");setResult(null);
    try {setResult(await askKnowledge(question));}
    catch(e){setError(e instanceof Error?e.message:"Không thể tra cứu");}
    finally{setBusy(false);}
  }
  return <><Nav/><main className="page">
    <h1>Trợ lý kiến thức nhà hàng</h1>
    <p className="subtitle">Tra cứu menu và quy trình đặt món với nguồn dẫn. Khi thiếu dữ liệu (đặc biệt dị ứng), hệ thống không đoán.</p>
    <form className="card" onSubmit={e=>void submit(e)}>
      <label htmlFor="knowledge-question">Câu hỏi</label>
      <textarea id="knowledge-question" maxLength={300} value={question} rows={3} onChange={e=>setQuestion(e.target.value)}/>
      <button className="btn btn-primary" style={{marginTop:12}} type="submit" disabled={busy||question.trim().length<4}>
        {busy?"Đang tra cứu...":"Tra cứu"}
      </button>
    </form>
    {error&&<p className="alert alert-error" role="alert">{error}</p>}
    {result&&<section className="card" aria-live="polite">
      <h2>{result.engine==="github-copilot-cli-grounded" ? "GitHub Copilot AI trả lời" : "Trả lời"}</h2>
      <p style={{whiteSpace:"pre-wrap"}}>{result.answer}</p>
      <p className="text-sm text-muted" style={{marginTop:12}}>
        Nguồn trả lời: {result.engine==="github-copilot-cli-grounded" ? "GitHub Copilot AI (đối chiếu nguồn)" : result.engine}
      </p>
      <h3 style={{marginTop:16}}>Minh chứng nguồn</h3>
      {result.evidence.length===0 ? <p>Không có nguồn đủ tin cậy.</p>:
      <ul style={{paddingLeft:22}}>{result.evidence.map(e=><li key={e.sourceId} style={{marginTop:10}}>
        <strong>[{e.sourceId}] {e.title}</strong><p>{e.excerpt}</p>
      </li>)}</ul>}
    </section>}
  </main></>;
}
