const test=require("node:test");
const assert=require("node:assert/strict");
const {ConverseCommand}=require("@aws-sdk/client-bedrock-runtime");
const {converseText,AiUnavailableError}=require("../dist/ai/bedrockConverse");

test("Bedrock Converse builds a bounded SDK command without app-configured credentials",async()=>{
  const names=["AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY","AWS_SESSION_TOKEN","BEDROCK_MODEL_ID"];
  const old=Object.fromEntries(names.map(n=>[n,process.env[n]]));
  for(const name of names) delete process.env[name];
  let captured;
  const client={send:async(command,options)=>{
    captured={command,options};
    return {
      output:{message:{content:[{text:'{"choiceIndex":0,"reason":"okay"}'}]}},
      usage:{inputTokens:15,outputTokens:8},
    };
  }};
  try{
    const result=await converseText("System instruction","User preference",client);
    assert.ok(captured.command instanceof ConverseCommand);
    assert.equal(captured.command.input.modelId,"amazon.nova-lite-v1:0");
    assert.deepEqual(captured.command.input.system,[{text:"System instruction"}]);
    assert.deepEqual(captured.command.input.messages,[{role:"user",content:[{text:"User preference"}]}]);
    assert.equal(captured.command.input.inferenceConfig.maxTokens,350);
    assert.ok(captured.options.abortSignal instanceof AbortSignal);
    assert.equal(result.text,'{"choiceIndex":0,"reason":"okay"}');
    assert.equal(result.inputTokens,15);
    assert.equal(result.outputTokens,8);
  }finally{
    for(const name of names) {
      if(old[name]===undefined) delete process.env[name];
      else process.env[name]=old[name];
    }
  }
});

test("Bedrock Converse rejects unsupported models and oversized inputs",async()=>{
  const old=process.env.BEDROCK_MODEL_ID;
  process.env.BEDROCK_MODEL_ID="unapproved-model";
  try{
    await assert.rejects(()=>converseText("instruction","question",{send:async()=>({})}),AiUnavailableError);
    process.env.BEDROCK_MODEL_ID="amazon.nova-lite-v1:0";
    await assert.rejects(()=>converseText("x".repeat(3001),"question",{send:async()=>({})}),AiUnavailableError);
  }finally{
    if(old===undefined) delete process.env.BEDROCK_MODEL_ID;
    else process.env.BEDROCK_MODEL_ID=old;
  }
});
