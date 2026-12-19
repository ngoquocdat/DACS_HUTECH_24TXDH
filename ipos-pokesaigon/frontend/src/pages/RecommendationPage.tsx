import { SlidersHorizontal, Sparkles, ChevronDown } from "lucide-react";
import { useState } from "react";
import Nav from "../components/Nav";
import {
  getCandidates,
  getAiRecommendation,
  type AiRecommendation,
  type MenuCandidate,
} from "../services/orderApi";
import { formatPrice, POKE_MENU } from "../constants/menu";
import "./RecommendationPage.css";

function menuName(items: readonly { id: string; name: string }[], id: string): string {
  return items.find(item => item.id === id)?.name ?? id;
}

function candidateDescription(candidate: MenuCandidate): string {
  const { selection } = candidate;
  return [
    menuName(POKE_MENU.proteins, selection.protein),
    menuName(POKE_MENU.bases, selection.base),
    ...selection.toppings.map(id => menuName(POKE_MENU.toppings, id)),
    menuName(POKE_MENU.sauces, selection.sauce),
    menuName(POKE_MENU.drinks, selection.drink),
  ].join(" · ");
}

function candidateIngredients(candidate: MenuCandidate) {
  const { selection } = candidate;
  return [
    { group: "base", id: selection.base, name: menuName(POKE_MENU.bases, selection.base) },
    { group: "protein", id: selection.protein, name: menuName(POKE_MENU.proteins, selection.protein) },
    ...selection.toppings.map(id => ({
      group: "topping",
      id,
      name: menuName(POKE_MENU.toppings, id),
    })),
    { group: "sauce", id: selection.sauce, name: menuName(POKE_MENU.sauces, selection.sauce) },
  ];
}

function IngredientGallery({ candidate }: { candidate: MenuCandidate }) {
  return (
    <ul className="recommendation-ingredients" aria-label="Nguyên liệu gợi ý cho poke">
      {candidateIngredients(candidate).map(ingredient => (
        <li className="recommendation-ingredient" key={`${ingredient.group}-${ingredient.id}`}>
          <span aria-hidden="true" className={`ingredient-photo ${ingredient.id}`} />
          <span>{ingredient.name}</span>
        </li>
      ))}
    </ul>
  );
}

export default function RecommendationPage() {
  const [budget, setBudget] = useState(160000);
  const [protein, setProtein] = useState("");
  const [avoidSpicy, setAvoidSpicy] = useState(true);
  const [results, setResults] = useState<MenuCandidate[] | null>(null);
  const [loadingAction, setLoadingAction] = useState<"rules" | "ai" | null>(null);
  const [prompt, setPrompt] = useState("Ưu tiên quinoa và cá hồi, không cay.");
  const [aiResult,setAiResult] = useState<AiRecommendation|null>(null);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoadingAction("rules");
    setAiResult(null);
    setResults(null);
    setError("");
    try {
      const res=await getCandidates({maxBudgetVnd:budget,protein: protein || undefined, avoidSpicy});
      setResults(res.items);
    } catch(e) {setError(e instanceof Error ? e.message : "Không thể gợi ý món");}
    finally {setLoadingAction(null);}
  }
  async function askAi() {
    setLoadingAction("ai");setError("");setAiResult(null);setResults(null);
    try {
      const value=await getAiRecommendation({prompt,maxBudgetVnd:budget,protein:protein||undefined,avoidSpicy});
      setAiResult(value);
    }catch(e){setError(e instanceof Error?e.message:"AI không khả dụng");}
    finally{setLoadingAction(null);}
  }
  return <><Nav /><main className="page recommendation-page">
    <header className="menu-heading"><h1>Gợi ý món theo ngân sách</h1>
    <p className="subtitle">Lọc theo các tùy chọn có sẵn hoặc mô tả sở thích để AI chọn món phù hợp từ thực đơn.</p></header>
    <form className="card" onSubmit={e=>void submit(e)}>
      <div className="field-pair"><div className="form-group"><label htmlFor="budget">Ngân sách tối đa</label>
      <div className="field-shell"><input required id="budget" type="number" min={99000} max={1000000} step={1000} value={budget}
        onChange={e=>setBudget(Number(e.target.value))}/><span>VND</span></div></div>
      <div className="form-group"><label htmlFor="protein">Loại protein</label>
      <div className="field-shell"><select id="protein" value={protein} onChange={e=>setProtein(e.target.value)}>
        <option value="">Bất kỳ</option>{POKE_MENU.proteins.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select><ChevronDown size={18} aria-hidden="true"/></div></div></div>
      <div className="form-group"><label className="check-row">
        <input type="checkbox" checked={avoidSpicy} onChange={e=>setAvoidSpicy(e.target.checked)}/> Không chọn sốt cay
      </label></div>
      <div className="form-group"><label htmlFor="ai-prompt">Yêu cầu thêm cho AI</label>
        <textarea id="ai-prompt" value={prompt} maxLength={400} rows={3} onChange={e=>setPrompt(e.target.value)} />
        <p className="text-sm text-muted">Chỉ nút “Gợi ý bằng AI” đọc phần này. “Lọc theo tùy chọn” chỉ áp dụng ngân sách, protein và lựa chọn sốt cay.</p>
      </div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
        <button className="btn btn-outline" disabled={loadingAction!==null} type="submit">
          <SlidersHorizontal size={17} aria-hidden="true"/>
          {loadingAction==="rules"?"Đang lọc...":"Lọc theo tùy chọn"}
        </button>
        <button className="btn btn-primary" disabled={loadingAction!==null||prompt.trim().length<3}
          type="button" onClick={e=>{if(e.currentTarget.form?.reportValidity()) void askAi();}}>
          <Sparkles size={17} aria-hidden="true"/>
          {loadingAction==="ai"?"AI đang chọn món...":"Gợi ý bằng AI"}
        </button>
      </div>
    </form>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {aiResult && <article className="card" aria-live="polite">
      <h2>Thực đơn đề xuất bởi AI</h2>
      <p className="text-sm text-muted">
        {!aiResult.choice
          ? "Không có món nào thỏa ngân sách và các bộ lọc đã chọn."
          : aiResult.engine==="github-copilot-cli"
            ? "Câu trả lời đề xuất chọn món ăn và giá được xác thực từ thực đơn nhà hàng bằng AI"
          : aiResult.engine==="bedrock-nova-lite"
            ? "Nova Lite đã chọn từ các món hợp lệ; backend xác nhận giá và tùy chọn."
            : "AI chưa trả lời; món bên dưới là phương án dự phòng theo quy tắc, không phải gợi ý do AI chọn."}
      </p>
      <p style={{marginTop:12}}>{aiResult.explanation}</p>
      {aiResult.choice && <>
        <p style={{marginTop:12}}><strong>{candidateDescription(aiResult.choice)} — {formatPrice(aiResult.choice.totalAmountVnd)}</strong></p>
        <IngredientGallery candidate={aiResult.choice} />
      </>}
      {aiResult.usage && <p className="text-sm text-muted">Tokens: {aiResult.usage.inputTokens} vào / {aiResult.usage.outputTokens} ra · {aiResult.usage.latencyMs}ms</p>}
    </article>}
    {results && (results.length===0 ? <p>Không có lựa chọn phù hợp ngân sách. Hãy tăng ngân sách.</p> :
      <section aria-label="Kết quả lọc theo tùy chọn">
        <h2>Kết quả lọc theo tùy chọn</h2>
        {results.map((r,i)=><article className="card" key={i}>
        <h2>{candidateDescription(r)}</h2>
        <IngredientGallery candidate={r} />
        <p>{r.reason}</p><p style={{marginTop:12}}><strong>{formatPrice(r.totalAmountVnd)}</strong></p>
      </article>)}</section>)}
  </main></>;
}
