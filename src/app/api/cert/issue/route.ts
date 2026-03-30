import { auth } from '@clerk/nextjs/server'
import clientPromise from '@/lib/mongodb'
import { NextResponse } from 'next/server'
import crypto from 'crypto'

export async function POST(req: Request) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized' },
        { status: 401 },
      )
    }

    const body = await req.json()
    const { publicKey } = body

    if (!publicKey) {
      return NextResponse.json(
        { success: false, message: 'No public key' },
        { status: 400 },
      )
    }

    const certPayload = {
      serialNumber: crypto.randomUUID(),
      userId,
      publicKey,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    }

    const signature = crypto
      .createHash('sha256')
      .update(JSON.stringify(certPayload))
      .digest('hex')

    const certificate = {
      payload: certPayload,
      signature,
      revoked: false,
      revokedAt: null,
      createdAt: new Date(),
    }

    const client = await clientPromise
    const db = client.db('certapp')

    await db.collection('certificates').insertOne(certificate)

    return NextResponse.json({
      success: true,
      message: '인증서 발급 완료',
      certificate,
    })
  } catch (error) {
    console.error('cert issue error:', error)
    return NextResponse.json(
      { success: false, message: '인증서 발급 중 오류 발생' },
      { status: 500 },
    )
  }
}
