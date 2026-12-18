import { NextRequest, NextResponse } from "next/server";

const AUTH_API = "https://us-central1-rabbito.cloudfunctions.net/auth";
const TENANT_ID = "slotit-ee6kr";

export async function POST(req: NextRequest) {
  const { email, password, displayName } = await req.json();

  if (!email || !password) {
    return NextResponse.json(
      { message: "Email and password required" },
      { status: 400 }
    );
  }

  try {
    // Create user via auth service signup endpoint with tenant
    const signupRes = await fetch(`${AUTH_API}/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        displayName: displayName || "",
        tenantId: TENANT_ID,
      }),
    });

    const signupData = await signupRes.json();

    if (!signupRes.ok || !signupData.success) {
      const errMsg = signupData.message || "Failed to create account";
      return NextResponse.json({ message: errMsg }, { status: signupRes.status });
    }

    return NextResponse.json({
      idToken: signupData.idToken,
      refreshToken: signupData.refreshToken,
      localId: signupData.localId,
      email: signupData.email || email,
      displayName: displayName || "",
    });
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}
