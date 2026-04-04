const algosdk = require("algosdk");

// 🔹 Connect to Algorand Testnet
const algodClient = new algosdk.Algodv2(
  "",
  "https://testnet-api.algonode.cloud",
  ""
);

// 🔹 ADD YOUR WALLET HERE
const sender = "ZMJUULVJVX36AOHWO66DURQVVQC33PLAONV7CHBAUKWYDA34FCGIA7MGL4";

// 🔹 Replace with your secret key
const secretKey = new Uint8Array([ 93, 144,  48, 228,   7, 158,  67, 149, 194,  36, 110,
  179, 163,  68,  37,  44, 222, 104, 218,  50, 254,  27,
   15, 125, 224,  70, 223,  35, 203,  60, 163,  80, 203,
   19,  74,  46, 169, 173, 247, 224,  56, 246, 119, 188,
   58,  70,  21, 172,   5, 189, 189,  96, 115, 107, 241,
   28,  32, 162, 173, 129, 131, 124,  40, 140
]);

// 🔹 Function to create transaction
async function createTransaction(hash) {
  try {
    const params = await algodClient.getTransactionParams().do();

    const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
      sender: sender,
      receiver: sender, // self transaction
      amount: 0,
      note: new TextEncoder().encode(hash),
      suggestedParams: params,
    });

    const signedTxn = txn.signTxn(secretKey);
    const txId = txn.txID();

    await algodClient.sendRawTransaction(signedTxn).do();

    return txId;
  } catch (err) {
    console.error("Blockchain Error:", err);
    throw err;
  }
}

module.exports = { createTransaction };