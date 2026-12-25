import connectdb from "@/server/db";
import Standard from "@/server/models/standard";
import { NextRequest, NextResponse } from "next/server";
import { cachedJsonResponse } from "@/server/api-cache";

export const revalidate = 60;

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const { newTitle: title, newDesc: desc } = await request.json();

  await connectdb();
  await Standard.findByIdAndUpdate(id, {
    title,
    desc,
  });

  return NextResponse.json({ message: "Standard updated" }, { status: 200 });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  await connectdb();
  const standard = await Standard.findOne({ _id: id });
  return cachedJsonResponse({ data: standard }, { request });
}
