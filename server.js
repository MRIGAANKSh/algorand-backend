const express = require("express");
const cors = require("cors");

const supabase = require("./supabase");
const { generateHash } = require("./utils");
const { createTransaction } = require("./algorand");

const app = express();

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

    // ================= VALIDATION =================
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

    // ================= INSERT ISSUE =================
    const { data, error } = await supabase
      .from("issues")
      .insert([
        {
          ...report,
          status: "pending" // MUST match DB constraint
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

    // ================= HASH GENERATION (SAFE) =================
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

    // ================= BLOCKCHAIN TX =================
    let txId = null;
    let blockchainStatus = "failed";

    if (hash) {
      try {
        txId = await createTransaction(hash);
        blockchainStatus = "success";
      } catch (txError) {
        console.error("❌ Algorand Error:", txError);
      }
    }

    // ================= SAFE STATUS =================
    const finalStatus = txId ? "submitted" : "pending";

    // ================= UPDATE ISSUE (SAFE) =================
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

      // IMPORTANT: still return success because insert worked
      return res.status(200).json({
        success: true,
        warning: "Inserted but update failed",
        report: savedIssue,
        hash,
        transactionId: txId
      });
    }

    // ================= RESPONSE =================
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

// ===================== SERVER START =====================
app.listen(3000, "0.0.0.0", () => {
  console.log("🚀 Server running on http://0.0.0.0:3000");
});