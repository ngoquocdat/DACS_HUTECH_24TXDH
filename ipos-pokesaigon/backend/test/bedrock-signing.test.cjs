const test=require("node:test");
const assert=require("node:assert/strict");
const {converseText,AiUnavailableError}=require("../dist/ai/bedrockConverse");
test("Bedrock Converse signs requests with temporary AWS credentials and no tokens in body",async()=>{
  const names=["AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY","AWS_SESSION_TOKEN","AWS_REGION","BEDROCK_MODEL_ID"];
  const old=Object.fromEntries(names.map(n=>[n,process.env[n]]));
  const previousFetch=global.fetch;
  process.env.AWS_ACCESS_KEY_ID="ASIAEXAMPLEKEY";process.env.AWS_SECRET_ACCESS_KEY="test-secret-do-not-use";
  process.env.AWS_SESSION_TOKEN="test-temporary-token";process.env.AWS_REGION="us-east-1";
  process.env.BEDROCK_MODEL_ID="amazon.nova-lite-v1:0";
  let captured;
  global.fetch=async(url,init)=>{
    captured={url,init};
    return {ok:true,json:async()=>({output:{message:{content:[{text:'{"choiceIndex":0,"reason":"okay"}'}]}},
      usage:{inputTokens:15,outputTokens:8}})};
  };
  try{
    const result=await converseText("System instruction","User preference");
    assert.equal(result.inputTokens,15);
    assert.equal(result.outputTokens,8);
    assert.match(captured.url,/bedrock-runtime\.us-east-1\.amazonaws\.com\/model\//);
    assert.match(captured.init.headers.authorization,/AWS4-HMAC-SHA256 Credential=ASIAEXAMPLEKEY/);
    assert.match(captured.init.headers.authorization,/SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token/);
    assert.equal(captured.init.headers["x-amz-security-token"],"test-temporary-token");
    assert.ok(!captured.init.body.includes("test-secret-do-not-use"));
    assert.ok(!captured.init.body.includes("test-temporary-token"));
  }finally {
    global.fetch=previousFetch;
    for(const n of names) if(old[n]===undefined)delete process.env[n];else process.env[n]=old[n];
  }
});
test("Bedrock Converse fails closed when credential environment is missing",async()=>{
  const old=process.env.AWS_ACCESS_KEY_ID;
  delete process.env.AWS_ACCESS_KEY_ID;
  try{await assert.rejects(()=>converseText("Instruction","question"),AiUnavailableError);}
  finally{if(old!==undefined)process.env.AWS_ACCESS_KEY_ID=old;}
});
