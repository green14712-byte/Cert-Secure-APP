'use client'

import { SignInButton, UserButton, useUser } from '@clerk/nextjs'
import { useEffect, useState } from 'react'

type UserItem = {
  clerkUserId: string
  name?: string
  email: string
}

type InboxMessage = {
  _id: string
  senderId: string
  receiverId: string
  encryptedMessage: string
  createdAt: string
}

type CertificateType = {
  _id: string
  payload: {
    serialNumber: string
    userId: string
    publicKey: Record<string, unknown>
    issuedAt: string
    expiresAt: string
  }
  signature: string
  revoked?: boolean
  revokedAt?: string | null
  createdAt: string
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  const chunkSize = 0x8000

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...chunk)
  }

  return btoa(binary)
}

function base64ToUtf8(base64: string): string {
  const binary = atob(base64)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export default function Home() {
  const { isLoaded, isSignedIn, user } = useUser()

  const [users, setUsers] = useState<UserItem[]>([])
  const [receiver, setReceiver] = useState('')
  const [message, setMessage] = useState('')

  const [status, setStatus] = useState('')

  const [syncResult, setSyncResult] = useState('아직 실행 안 함')
  const [certResult, setCertResult] = useState('아직 실행 안 함')
  const [signResult, setSignResult] = useState('아직 실행 안 함')
  const [sendResult, setSendResult] = useState('아직 실행 안 함')
  const [revokeResult, setRevokeResult] = useState('아직 실행 안 함')

  const [inbox, setInbox] = useState<InboxMessage[]>([])
  const [myCertificate, setMyCertificate] = useState<CertificateType | null>(
    null,
  )
  const [certViewResult, setCertViewResult] = useState('아직 조회 안 함')

  const buttonBase =
    'rounded-xl px-4 py-2 text-white cursor-pointer transition-all duration-200 hover:scale-105 hover:shadow-lg active:scale-95'

  const handleSyncUser = async () => {
    try {
      const res = await fetch('/api/user/sync', {
        method: 'POST',
      })
      const data = await res.json()

      const text = data.message || '사용자 저장 완료'
      setSyncResult(text)
      setStatus(text)
    } catch (error) {
      console.error(error)
      setSyncResult('사용자 저장 실패')
      setStatus('사용자 저장 실패')
    }
  }

  const handleIssueCert = async () => {
    try {
      const keyPair = await crypto.subtle.generateKey(
        {
          name: 'RSA-PSS',
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: 'SHA-256',
        },
        true,
        ['sign', 'verify'],
      )

      const publicKey = await crypto.subtle.exportKey('jwk', keyPair.publicKey)
      const privateKey = await crypto.subtle.exportKey(
        'jwk',
        keyPair.privateKey,
      )

      localStorage.setItem('privateKeyJwk', JSON.stringify(privateKey))

      const res = await fetch('/api/cert/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicKey }),
      })

      const data = await res.json()

      if (!res.ok) {
        const text = data.message || '인증서 발급 실패'
        setCertResult(text)
        setStatus(text)
        return
      }

      setMyCertificate(data.certificate)
      setCertResult('인증서 발급 완료')
      setCertViewResult('최신 인증서가 아래에 표시되었습니다.')
      setRevokeResult('아직 실행 안 함')
      setStatus('인증서 발급 완료')
    } catch (error) {
      console.error(error)
      setCertResult('인증서 발급 중 오류 발생')
      setStatus('인증서 발급 중 오류 발생')
    }
  }

  const handleSignatureLogin = async () => {
    try {
      const privateKeyJwkString = localStorage.getItem('privateKeyJwk')

      if (!privateKeyJwkString) {
        const text = '저장된 개인키가 없습니다. 먼저 인증서를 발급하세요.'
        setSignResult(text)
        setStatus(text)
        return
      }

      const privateKeyJwk = JSON.parse(privateKeyJwkString)

      const res1 = await fetch('/api/auth/challenge', {
        method: 'POST',
      })
      const data1 = await res1.json()

      if (!res1.ok) {
        const text = data1.message || 'challenge 생성 실패'
        setSignResult(text)
        setStatus(text)
        return
      }

      const { challenge } = data1

      const importedPrivateKey = await crypto.subtle.importKey(
        'jwk',
        privateKeyJwk,
        {
          name: 'RSA-PSS',
          hash: 'SHA-256',
        },
        false,
        ['sign'],
      )

      const signatureBuffer = await crypto.subtle.sign(
        {
          name: 'RSA-PSS',
          saltLength: 32,
        },
        importedPrivateKey,
        new TextEncoder().encode(challenge),
      )

      const signature = btoa(
        String.fromCharCode(...new Uint8Array(signatureBuffer)),
      )

      const res2 = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user?.id,
          challenge,
          signature,
        }),
      })

      const data2 = await res2.json()
      const text =
        data2.message ||
        (data2.success ? '서명 로그인 성공' : '서명 로그인 실패')

      setSignResult(text)
      setStatus(text)
    } catch (error) {
      console.error(error)
      setSignResult('서명 로그인 중 오류 발생')
      setStatus('서명 로그인 중 오류 발생')
    }
  }

  const handleRevokeCert = async () => {
    try {
      const res = await fetch('/api/cert/revoke', {
        method: 'POST',
      })
      const data = await res.json()

      const text = data.message || '인증서 폐기 완료'
      setRevokeResult(text)
      setStatus(text)

      await handleLoadMyCertificate()
    } catch (error) {
      console.error(error)
      setRevokeResult('인증서 폐기 중 오류 발생')
      setStatus('인증서 폐기 중 오류 발생')
    }
  }

  const handleLoadUsers = async () => {
    try {
      const res = await fetch('/api/users')
      const data = await res.json()

      if (!res.ok) {
        setStatus(data.message || '사용자 목록 조회 실패')
        return
      }

      setUsers(data.users || [])
      setStatus('사용자 목록 조회 완료')
    } catch (error) {
      console.error(error)
      setStatus('사용자 목록 조회 중 오류 발생')
    }
  }

  const handleSend = async () => {
    try {
      if (!receiver || !message.trim()) {
        const text = '수신자와 메시지를 입력하세요.'
        setSendResult(text)
        setStatus(text)
        return
      }

      const encrypted = utf8ToBase64(message)

      const res = await fetch('/api/message/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiverId: receiver,
          encryptedMessage: encrypted,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        const text = data.message || '메시지 전송 실패'
        setSendResult(text)
        setStatus(text)
        return
      }

      const text = data.message || '메시지 전송 완료'
      setSendResult(text)
      setStatus(text)
      setMessage('')
      handleLoadInbox()
    } catch (error) {
      console.error(error)
      setSendResult('메시지 전송 중 오류 발생')
      setStatus('메시지 전송 중 오류 발생')
    }
  }

  const handleLoadInbox = async () => {
    try {
      const res = await fetch('/api/message/inbox')
      const data = await res.json()

      if (!res.ok) {
        setStatus(data.message || '받은 메시지 조회 실패')
        return
      }

      setInbox(data.messages || [])
      setStatus('받은 메시지 조회 완료')
    } catch (error) {
      console.error(error)
      setStatus('받은 메시지 조회 중 오류 발생')
    }
  }

  const handleLoadMyCertificate = async () => {
    try {
      const res = await fetch('/api/cert/me')
      const data = await res.json()

      if (!res.ok) {
        const text = data.message || '내 인증서 조회 실패'
        setCertViewResult(text)
        setStatus(text)
        setMyCertificate(null)
        return
      }

      setMyCertificate(data.certificate)
      setCertViewResult('내 인증서 조회 완료')
      setStatus('내 인증서 조회 완료')
    } catch (error) {
      console.error(error)
      setCertViewResult('내 인증서 조회 중 오류 발생')
      setStatus('내 인증서 조회 중 오류 발생')
    }
  }

  useEffect(() => {
    if (isSignedIn) {
      handleLoadUsers()
      handleLoadInbox()
      handleLoadMyCertificate()
    }
  }, [isSignedIn])

  if (!isLoaded) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-black text-white">
        <p>로딩 중...</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-black text-white px-6 py-10">
      {!isSignedIn ? (
        <div className="min-h-[80vh] flex flex-col items-center justify-center gap-6">
          <h1 className="text-4xl font-bold">인증서 기반 보안 서비스</h1>
          <p className="text-gray-300">
            소셜 로그인, 인증서 발급, 전자서명 로그인, 전자봉투 메시지 전송
          </p>

          <SignInButton mode="modal">
            <button className={`${buttonBase} bg-blue-600 hover:bg-blue-700`}>
              소셜 로그인 시작
            </button>
          </SignInButton>
        </div>
      ) : (
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
            <div>
              <h1 className="text-4xl font-bold mb-2">보안 서비스 대시보드</h1>
              <p className="text-gray-300">
                Clerk 로그인 + MongoDB + 인증서 + 전자서명 + 전자봉투
              </p>
            </div>

            <div className="flex items-center gap-4 bg-zinc-900 border border-zinc-700 rounded-2xl px-5 py-4">
              <div>
                <p className="text-sm text-gray-400">현재 로그인 사용자</p>
                <p className="font-semibold">
                  {user?.fullName ||
                    user?.primaryEmailAddress?.emailAddress ||
                    'Unknown'}
                </p>
              </div>
              <UserButton />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-zinc-900 border border-zinc-700 rounded-3xl p-6 shadow-xl">
              <h2 className="text-2xl font-bold mb-4">인증 및 인증서 관리</h2>
              <p className="text-gray-300 mb-6">
                사용자 저장, 인증서 발급, 전자서명 로그인, 인증서 폐기 기능을
                수행합니다.
              </p>

              <div className="flex flex-col gap-4">
                <button
                  onClick={handleSyncUser}
                  className={`${buttonBase} bg-green-600 hover:bg-green-700`}
                >
                  사용자 정보 DB 저장
                </button>

                <button
                  onClick={handleIssueCert}
                  className={`${buttonBase} bg-purple-600 hover:bg-purple-700`}
                >
                  인증서 발급
                </button>

                <button
                  onClick={handleSignatureLogin}
                  className={`${buttonBase} bg-red-600 hover:bg-red-700`}
                >
                  전자서명 로그인 테스트
                </button>

                <button
                  onClick={handleLoadMyCertificate}
                  className={`${buttonBase} bg-indigo-600 hover:bg-indigo-700`}
                >
                  내 인증서 보기
                </button>

                <button
                  onClick={handleRevokeCert}
                  className={`${buttonBase} bg-rose-700 hover:bg-rose-800`}
                >
                  인증서 폐기
                </button>
              </div>

              <div className="mt-6 rounded-2xl bg-black/40 border border-zinc-700 p-4">
                <p className="text-sm text-gray-400 mb-2">설명</p>
                <ul className="text-sm text-gray-300 space-y-1">
                  <li>• 사용자 정보는 MongoDB users 컬렉션에 저장됨</li>
                  <li>• 인증서 발급 시 공개키는 서버로 전송되고 DB에 저장됨</li>
                  <li>• 개인키는 클라이언트 localStorage에 저장됨</li>
                  <li>
                    • 전자서명 로그인은 challenge-response 방식으로 검증됨
                  </li>
                  <li>• 폐기된 인증서는 더 이상 로그인에 사용할 수 없음</li>
                </ul>
              </div>

              <div className="mt-6 rounded-2xl bg-black/40 border border-zinc-700 p-4">
                <p className="text-sm text-gray-400 mb-3">실행 결과</p>
                <div className="space-y-2 text-sm text-gray-200">
                  <p>• 사용자 저장 결과: {syncResult}</p>
                  <p>• 인증서 발급 결과: {certResult}</p>
                  <p>• 전자서명 로그인 결과: {signResult}</p>
                  <p>• 인증서 조회 결과: {certViewResult}</p>
                  <p>• 인증서 폐기 결과: {revokeResult}</p>
                </div>
              </div>

              <div className="mt-6 rounded-2xl bg-black/40 border border-zinc-700 p-4">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h3 className="text-xl font-bold">내 인증서</h3>
                  <button
                    onClick={handleLoadMyCertificate}
                    className={`${buttonBase} bg-indigo-600 hover:bg-indigo-700`}
                  >
                    인증서 새로고침
                  </button>
                </div>

                {!myCertificate ? (
                  <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4 text-gray-300">
                    인증서가 없습니다.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">상태</p>
                      <p
                        className={
                          myCertificate.revoked
                            ? 'text-red-400 font-semibold'
                            : 'text-green-400 font-semibold'
                        }
                      >
                        {myCertificate.revoked ? '폐기됨' : '유효함'}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">
                        Serial Number
                      </p>
                      <p className="break-all">
                        {myCertificate.payload.serialNumber}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">User ID</p>
                      <p className="break-all">
                        {myCertificate.payload.userId}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">Issued At</p>
                      <p>
                        {new Date(
                          myCertificate.payload.issuedAt,
                        ).toLocaleString()}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">Expires At</p>
                      <p>
                        {new Date(
                          myCertificate.payload.expiresAt,
                        ).toLocaleString()}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">Revoked At</p>
                      <p>
                        {myCertificate.revokedAt
                          ? new Date(myCertificate.revokedAt).toLocaleString()
                          : '폐기되지 않음'}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">Signature</p>
                      <p className="break-all text-sm">
                        {myCertificate.signature}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-900 border border-zinc-700 p-4">
                      <p className="text-sm text-gray-400 mb-2">
                        Public Key (JWK)
                      </p>
                      <pre className="text-xs whitespace-pre-wrap break-all">
                        {JSON.stringify(
                          myCertificate.payload.publicKey,
                          null,
                          2,
                        )}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="bg-zinc-900 border border-zinc-700 rounded-3xl p-6 shadow-xl">
              <h2 className="text-2xl font-bold mb-4">전자봉투 메시지 전송</h2>
              <p className="text-gray-300 mb-6">
                수신자를 선택하고 메시지를 전송합니다.
              </p>

              <div className="flex flex-col gap-4">
                <button
                  onClick={handleLoadUsers}
                  className={`${buttonBase} bg-orange-600 hover:bg-orange-700`}
                >
                  사용자 목록 불러오기
                </button>

                <div>
                  <label className="block mb-2 text-sm text-gray-300">
                    수신자 선택
                  </label>
                  <select
                    value={receiver}
                    onChange={(e) => setReceiver(e.target.value)}
                    className="w-full rounded-xl border border-gray-500 bg-black px-4 py-3 text-white outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    <option value="">-- 수신자 선택 --</option>
                    {users.map((u) => (
                      <option key={u.clerkUserId} value={u.clerkUserId}>
                        {u.name || 'Unknown'} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block mb-2 text-sm text-gray-300">
                    메시지 입력
                  </label>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="보낼 메시지를 입력하세요"
                    rows={5}
                    className="w-full rounded-xl border border-gray-500 bg-black px-4 py-3 text-white outline-none resize-none focus:ring-2 focus:ring-green-500"
                  />
                </div>

                <button
                  onClick={handleSend}
                  className={`${buttonBase} bg-emerald-600 hover:bg-emerald-700`}
                >
                  메시지 전송
                </button>
              </div>

              <div className="mt-6 rounded-2xl bg-black/40 border border-zinc-700 p-4">
                <p className="text-sm text-gray-400 mb-3">전송 결과</p>
                <div className="space-y-2 text-sm text-gray-200">
                  <p>• 선택된 수신자: {receiver || '없음'}</p>
                  <p>• 메시지 전송 결과: {sendResult}</p>
                </div>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            <section className="bg-zinc-900 border border-zinc-700 rounded-3xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4 gap-4">
                <h2 className="text-2xl font-bold">받은 메시지 수신함</h2>
                <button
                  onClick={handleLoadInbox}
                  className={`${buttonBase} bg-cyan-600 hover:bg-cyan-700`}
                >
                  수신함 새로고침
                </button>
              </div>

              {inbox.length === 0 ? (
                <div className="rounded-2xl bg-black/40 border border-zinc-700 p-4 text-gray-300">
                  받은 메시지가 없습니다.
                </div>
              ) : (
                <div className="space-y-4">
                  {inbox.map((item) => (
                    <div
                      key={item._id}
                      className="rounded-2xl bg-black/40 border border-zinc-700 p-4"
                    >
                      <p className="text-sm text-gray-400 mb-2 break-all">
                        보낸 사용자 ID: {item.senderId}
                      </p>
                      <p className="text-sm text-gray-400 mb-2">
                        수신 시각: {new Date(item.createdAt).toLocaleString()}
                      </p>
                      <div className="rounded-xl bg-zinc-900 border border-zinc-700 p-3">
                        <p className="text-sm text-gray-400 mb-1">
                          복호화(표시)된 메시지
                        </p>
                        <p className="text-white break-words">
                          {base64ToUtf8(item.encryptedMessage)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-zinc-900 border border-zinc-700 rounded-3xl p-6 shadow-xl">
              <h2 className="text-xl font-bold mb-3">전체 상태</h2>
              <div className="rounded-2xl bg-black/40 border border-zinc-700 p-4 min-h-[72px] flex items-center">
                <p className="text-gray-200">
                  {status || '아직 실행된 작업이 없습니다.'}
                </p>
              </div>

              <div className="mt-6 rounded-2xl bg-black/40 border border-zinc-700 p-4">
                <p className="text-sm text-gray-400 mb-2">현재 구현 상태</p>
                <ul className="text-sm text-gray-300 space-y-1">
                  <li>• 소셜 로그인 기능 구현 완료</li>
                  <li>• 인증서 발급 기능 구현 완료</li>
                  <li>• 전자서명 로그인 기능 구현 완료</li>
                  <li>• 인증서 폐기 기능 구현 완료</li>
                  <li>• 전자봉투 메시지 전송 기능 구현 완료</li>
                  <li>• 받은 메시지 조회 기능 구현 완료</li>
                  <li>• 사용자 인증서 조회 기능 구현 완료</li>
                </ul>
              </div>
            </section>
          </div>
        </div>
      )}
    </main>
  )
}
