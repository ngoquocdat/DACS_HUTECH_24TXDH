const test = require("node:test");
const assert = require("node:assert/strict");
const { generateCandidates } = require("../dist/services/recommendationService");
const { parseAiChoice, recommendWithBedrock, isAiRecommendationInput } = require("../dist/ai/aiRecommendation");
const { parseToolSelection, askManagerCopilot, executeReadOnlyTool } = require("../dist/ai/managerCopilot");
const { retrieveKnowledge, answerKnowledge, answerKnowledgeWithCopilot } = require("../dist/ai/knowledgeAssistant");
const { handler } = require("../dist/handler");

const result = text => ({text,modelId:"amazon.nova-lite-v1:0",inputTokens:40,outputTokens:15,latencyMs:70});
const req={prompt:"Tôi muốn poke cá hồi trong ngân sách",maxBudgetVnd:165000,protein:"salmon",avoidSpicy:true};
test("AI recommendation accepts only bounded prompt and menu constraints", () => {
  assert.equal(isAiRecommendationInput(req),true);
  assert.equal(isAiRecommendationInput({...req,prompt:"x".repeat(401)}),false);
  const candidates=generateCandidates(req);
  assert.ok(candidates.length>0);
  assert.equal(parseAiChoice('{"choiceIndex":0,"reason":"Hợp ngân sách"}',candidates).index,0);
  assert.equal(parseAiChoice('{"choiceIndex":999,"reason":"Hợp ngân sách"}',candidates),null);
  assert.equal(parseAiChoice('{"choiceIndex":0,"reason":"Hợp ngân sách","price":1}',candidates),null);
  assert.equal(parseAiChoice('{"choiceIndex":0,"reason":"a"}',candidates),null);
});
test("AI recommendation never takes menu ID or price from model", async () => {
  const response=await recommendWithBedrock(req,async()=>result('{"choiceIndex":0,"reason":"Phần phù hợp ngân sách"}'));
  assert.equal(response.engine,"bedrock-nova-lite");
  assert.equal(response.choice.selection.protein,"salmon");
  assert.ok(response.choice.totalAmountVnd<=req.maxBudgetVnd);
  assert.equal(response.usage.inputTokens,40);
});
test("AI receives all affordable menu choices so it can honor a non-cheapest base preference", async () => {
  const prompt="Ưu tiên quinoa và cá hồi. "+"x".repeat(400-"Ưu tiên quinoa và cá hồi. ".length);
  const preference={prompt,maxBudgetVnd:1000000,avoidSpicy:false};
  let choices;
  const response=await recommendWithBedrock(preference,async(_system,user)=>{
    const request=JSON.parse(user);
    choices=request.choices;
    const choiceIndex=choices.findIndex(choice=>choice[1]==="quinoa");
    assert.notEqual(choiceIndex,-1);
    assert.ok(user.length<=6000);
    return result(JSON.stringify({choiceIndex,reason:"Chọn quinoa theo sở thích"}));
  });
  assert.ok(choices.length>5);
  assert.equal(response.choice.selection.base,"quinoa");
});
test("unavailable and malformed model return explicitly labeled deterministic fallback", async () => {
  const a=await recommendWithBedrock(req,async()=>{throw Error("offline");});
  const b=await recommendWithBedrock(req,async()=>result("Invent salmon price 1 VND"));
  assert.equal(a.engine,"deterministic-fallback");
  assert.equal(b.engine,"deterministic-fallback");
  assert.ok(a.choice.totalAmountVnd<=req.maxBudgetVnd);
});
const summary={totalOrders:4,paidOrders:2,cancelledOrders:1,revenueVnd:150000,averagePaidOrderVnd:75000,
  statusCounts:{PENDING:1,PREPARING:0,READY:0,PAID:2,CANCELLED:1},
  topProteins:[{id:"salmon",quantity:3}],salesByDay:[]};
test("Copilot parser only allows one read-only analytics tool",()=>{
  assert.equal(parseToolSelection('{"tool":"getRevenueSummary"}'),"getRevenueSummary");
  assert.equal(parseToolSelection('{"tool":"markPaid"}'),null);
  assert.equal(parseToolSelection('{"tool":"getRevenueSummary","mutation":"delete"}'),null);
});
test("Copilot answer comes from authoritative analytics, not from LLM free text",async()=>{
  const response=await askManagerCopilot("Doanh thu hiện tại là bao nhiêu?",summary,
    async()=>result('{"tool":"getRevenueSummary"}'));
  assert.equal(response.engine,"bedrock-nova-lite");
  assert.equal(response.data.revenueVnd,150000);
  assert.match(response.answer,/150\.000/);
  const fallback=await askManagerCopilot("Top protein nào bán chạy?",summary,async()=>{throw Error("no model");});
  assert.equal(fallback.engine,"deterministic-fallback");
  assert.equal(fallback.tool,"getTopProteins");
  assert.deepEqual(executeReadOnlyTool("getTopProteins",summary).data,{topProteins:[{id:"salmon",quantity:3}]});
});
test("RAG refuses unsupported allergen assertions",async()=>{
  assert.deepEqual(retrieveKnowledge("Cá hồi có dị ứng gì không?"),[]);
  const answer=await answerKnowledge("Cho biết dị ứng hải sản?",async()=>{throw Error("must not call");});
  assert.equal(answer.engine,"abstain");
  assert.equal(answer.evidence.length,0);
});
test("Knowledge returns actual menu evidence and cites its source",async()=>{
  const evidence=retrieveKnowledge("Giá salmon protein là bao nhiêu?");
  assert.ok(evidence.some(x=>x.sourceId==="menu-proteins"));
  const a=await answerKnowledge("Salmon protein giá bao nhiêu?",async()=>result("Salmon phụ thu 45000 VND [menu-proteins]"));
  assert.equal(a.engine,"bedrock-grounded");
  assert.ok(a.evidence.some(x=>x.sourceId==="menu-proteins"));
  const ungrounded=await answerKnowledge("Salmon protein giá bao nhiêu?",async()=>result("Salmon 0 đồng, không nguồn dẫn"));
  assert.equal(ungrounded.engine,"retrieval-only");
});
test("Copilot knowledge answer must cite retrieved menu evidence",async()=>{
  const answer=await answerKnowledgeWithCopilot("Poke bowl có những loại protein nào?",async(_system,user)=>{
    const request=JSON.parse(user);
    assert.ok(request.evidence.some(item=>item.sourceId==="menu-proteins"));
    return "Có Salmon và Tuna trong thực đơn [menu-proteins].";
  });
  assert.equal(answer.engine,"github-copilot-cli-grounded");
  assert.ok(answer.evidence.some(item=>item.sourceId==="menu-proteins"));

  const ungrounded=await answerKnowledgeWithCopilot("Poke bowl có những loại protein nào?",async()=> "Salmon và Tuna.");
  assert.equal(ungrounded.engine,"retrieval-only");
});
test("Copilot knowledge answer abstains on unsupported allergen questions",async()=>{
  let called=false;
  const answer=await answerKnowledgeWithCopilot("Cá hồi có dị ứng gì không?",async()=>{called=true;return "guess";});
  assert.equal(answer.engine,"abstain");
  assert.equal(answer.evidence.length,0);
  assert.equal(called,false);
});
test("AI endpoints require verified JWT; manager Copilot rejects customer",async()=>{
  const unsigned={rawPath:"/recommendations/ai",body:JSON.stringify(req),requestContext:{http:{method:"POST",path:"/recommendations/ai"}}};
  assert.equal((await handler(unsigned)).statusCode,401);
  const before=process.env.COGNITO_CLIENT_ID;process.env.COGNITO_CLIENT_ID="app";
  try{
    const event={rawPath:"/manager/copilot",body:JSON.stringify({question:"Doanh thu hiện tại?"}),
      requestContext:{http:{method:"POST",path:"/manager/copilot"},authorizer:{jwt:{claims:{sub:"customer",client_id:"app",token_use:"access"}}}}};
    assert.equal((await handler(event)).statusCode,403);
  }finally{
    if(before===undefined)delete process.env.COGNITO_CLIENT_ID;else process.env.COGNITO_CLIENT_ID=before;
  }
});
