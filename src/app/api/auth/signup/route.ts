import { NextRequest, NextResponse } from "next/server";

const GUEST_API = "https://guest-awlhauklia-uc.a.run.app";
const AUTH_API = "https://us-central1-rabbito.cloudfunctions.net/auth";

export async function POST(req: NextRequest) {
  const { email, password, displayName } = await req.json();

  if (!email || !password) {
    return NextResponse.json(
      { message: "Email and password required" },
      { status: 400 }
    );
  }

  // Split displayName into first/last
  const parts = (displayName || "").trim().split(/\s+/);
  const firstName = parts[0] || "";
  const lastName = parts.slice(1).join(" ") || "";

  try {
    // Step 1: Create user via guest service
    const createRes = await fetch(`${GUEST_API}/user`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        provider: "email",
        firstName,
        lastName,
        app: "slotitnow",
      }),
    });

    const createData = await createRes.json();

    if (!createRes.ok || !createData.success) {
      const errMsg = createData.message || "Failed to create account";
      return NextResponse.json({ message: errMsg }, { status: createRes.status });
    }

    // Step 2: Login via auth service to get tokens
    const loginRes = await fetch(AUTH_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://slotitnow.com",
      },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    });

    const loginData = await loginRes.json();

    if (!loginRes.ok) {
      // User was created but login failed — still return success info
      console.error("Login after signup failed:", loginData);
      return NextResponse.json(
        { message: "Account created but login failed. Please sign in manually." },
        { status: 201 }
      );
    }

    return NextResponse.json({
      idToken: loginData.idToken,
      refreshToken: loginData.refreshToken,
      localId: loginData.localId,
      email: loginData.email,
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
