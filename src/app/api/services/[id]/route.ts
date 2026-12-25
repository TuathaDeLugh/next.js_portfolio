import connectdb from "@/server/db";
import Service from "@/server/models/service";
import { NextRequest, NextResponse } from "next/server";
import { cachedJsonResponse } from "@/server/api-cache";

export const revalidate = 60;

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const {
    newTitle: title,
    newDesc: desc,
    newIcon: icon,
    newColor: color,
  } = await request.json();

  await connectdb();
  await Service.findByIdAndUpdate(id, {
    title,
    desc,
    icon,
    color,
  });

  return NextResponse.json({ message: "Service updated" }, { status: 200 });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  await connectdb();
  const service = await Service.findOne({ _id: id });
  return cachedJsonResponse({ data: service }, { request });
}
