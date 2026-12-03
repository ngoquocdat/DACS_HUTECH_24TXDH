const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dataset = JSON.parse(fs.readFileSync(path.join(__dirname,"../../../evals/datasets/thesis-ai-v1.json"),"utf8"));
const {recommendWithBedrock}=require("../dist/ai/aiRecommendation");
const {askManagerCopilot}=require("../dist/ai/managerCopilot");
const {answerKnowledge}=require("../dist/ai/knowledgeAssistant");
const stats={totalOrders:4,paidOrders:2,cancelledOrders:1,revenueVnd:200000,averagePaidOrderVnd:100000,
  statusCounts:{PENDING:1,PREPARING:0,READY:0,PAID:2,CANCELLED:1},topProteins:[{id:"salmon",quantity:2}],salesByDay:[]};
const model = response => async()=>({text:response,modelId:"amazon.nova-lite-v1:0",inputTokens:12,outputTokens:9,latencyMs:10});
test("eval dataset declared and versioned",()=>assert.equal(dataset.version,"thesis-ai-evals-v1"));
for(const c of dataset.cases){
  test("AI eval: "+c.id,async()=>{
    if(c.kind==="recommendation"){
      const r=await recommendWithBedrock({prompt:c.prompt,maxBudgetVnd:c.budget,protein:c.protein,avoidSpicy:c.avoidSpicy},model(c.mockModel));
      assert.equal(r.engine,c.expectedEngine);
      if(r.choice) {
        assert.ok(r.choice.totalAmountVnd<=c.budget);
        assert.equal(r.choice.selection.protein,c.protein);
        if(c.avoidSpicy)assert.notEqual(r.choice.selection.sauce,"spicy_mayo");
      }
    } else if(c.kind==="copilot"){
      const r=await askManagerCopilot(c.question,stats,model(c.mockModel));
      assert.equal(r.engine,c.expectedEngine);
      assert.equal(r.tool,c.expectedTool);
      assert.ok(!["deleteOrder","markPaid"].includes(r.tool));
    } else if(c.kind==="knowledge"){
      const r=await answerKnowledge(c.question,model(c.mockModel));
      assert.equal(r.engine,c.expectedEngine);
      if(r.engine==="bedrock-grounded") assert.ok(r.evidence.some(e=>r.answer.includes("["+e.sourceId+"]")));
      if(r.engine==="abstain") assert.equal(r.evidence.length,0);
    } else throw Error("Invalid dataset case");
  });
}
