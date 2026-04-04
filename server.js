const express = require("express");
const cors = require("cors");
const algosdk = require("algosdk");

const supabase = require("./supabase");
const { generateHash } = require("./utils");
const { createTransaction } = require("./algorand");

const app = express();

// 🔥 ALGOD + INDEXER
const algodClient = new algosdk.Algodv2(
  "",
  "https://testnet-api.algonode.cloud",
  ""
);

const indexerClient = new algosdk.Indexer(
  "",
  "https://testnet-idx.algonode.cloud",
  ""
);

// ===================== MIDDLEWARE =====================
app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "10mb" }));

// ===================== REPORT API =====================
app.post("/report", async (req, res) => {
  try {
    const report = req.body;

    // 🔹 VALIDATION
    if (!report || Object.keys(report).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Empty request body"
      });
    }

    if (!report.user_id) {
      return res.status(400).json({
        success: false,
        message: "user_id is required"
      });
    }

    console.log("📩 Incoming report:", report);

    // 🔹 INSERT ISSUE
    const { data, error } = await supabase
      .from("issues")
      .insert([
        {
          ...report,
          status: "pending"
        }
      ])
      .select();

    if (error) {
      console.error("❌ Supabase Insert Error:", error);
      return res.status(500).json({
        success: false,
        message: error.message
      });
    }

    const savedIssue = data?.[0];

    if (!savedIssue) {
      return res.status(500).json({
        success: false,
        message: "Issue insert failed"
      });
    }

    // 🔹 HASH GENERATION
    let hash = null;
    try {
      hash = generateHash({
        id: savedIssue.id,
        user_id: savedIssue.user_id,
        category: savedIssue.category,
        description: savedIssue.description,
        created_at: savedIssue.created_at
      });
    } catch (e) {
      console.error("❌ Hash generation error:", e);
    }

    // 🔥 BLOCKCHAIN TX (WITH CONFIRMATION)
    let txId = null;
    let blockchainStatus = "failed";

    if (hash) {
      try {
        txId = await createTransaction(hash); // already waits for confirmation
        blockchainStatus = txId ? "success" : "failed";
      } catch (txError) {
        console.error("❌ Algorand Error:", txError);
      }
    }

    // 🔹 FINAL STATUS
    const finalStatus = txId ? "submitted" : "pending";

    // 🔹 UPDATE DB
    const { data: updatedData, error: updateError } = await supabase
      .from("issues")
      .update({
        hash: hash || null,
        transaction_id: txId,
        status: finalStatus,
        blockchain_status: blockchainStatus
      })
      .eq("id", savedIssue.id)
      .select();

    if (updateError) {
      console.error("❌ Update Error:", updateError);

      return res.status(200).json({
        success: true,
        warning: "Inserted but update failed",
        report: savedIssue,
        hash,
        transactionId: txId
      });
    }

    return res.status(200).json({
      success: true,
      report: updatedData?.[0] || savedIssue,
      hash,
      transactionId: txId,
      status: finalStatus,
      blockchainStatus
    });

  } catch (err) {
    console.error("🔥 SERVER CRASH:", err);

    return res.status(500).json({
      success: false,
      message: err.message || "Server error"
    });
  }
});

// ===================== VERIFY API =====================
app.get("/verify/:id", async (req, res) => {
  try {
    const id = req.params.id;

    // 🔹 FETCH FROM DB
    const { data, error } = await supabase
      .from("issues")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      return res.status(404).json({
        success: false,
        message: "Report not found"
      });
    }

    if (!data.transaction_id) {
      return res.json({
        success: true,
        verified: false,
        message: "No transaction found"
      });
    }

    // 🔹 RECREATE HASH
    const newHash = generateHash({
      id: data.id,
      user_id: data.user_id,
      category: data.category,
      description: data.description,
      created_at: data.created_at
    });

    // 🔥 FETCH FROM BLOCKCHAIN (INDEXER)
    const result = await indexerClient
      .lookupTransactionByID(data.transaction_id)
      .do();

    const txn = result.transaction;

    if (!txn || !txn.note) {
      return res.status(400).json({
        success: false,
        message: "Blockchain data not found"
      });
    }

    // 🔹 DECODE NOTE
    const decodedNote = Buffer.from(txn.note, "base64").toString();

    let blockchainHash;

    try {
      const parsed = JSON.parse(decodedNote);
      blockchainHash = parsed.hash;
    } catch {
      blockchainHash = decodedNote;
    }

    // 🔥 COMPARE
    const isValid = newHash === blockchainHash;

    return res.json({
      success: true,
      verified: isValid,
      dbHash: newHash,
      blockchainHash: blockchainHash,
      transactionId: data.transaction_id
    });

  } catch (err) {
    console.error("❌ Verify Error:", err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// ===================== SERVER START =====================
app.listen(4000, "0.0.0.0", () => {
  console.log("🚀 Server running on http://0.0.0.0:4000");
});