#!/usr/bin/env node
/**
 * SyncForge Reproducible Synchronization Benchmark
 * Usage: node scripts/benchmark-sync.mjs [baseUrl] [clients] [opsPerClient]
 * Example: node scripts/benchmark-sync.mjs http://localhost:8080/api/v1 5 20
 */
import crypto from 'node:crypto'

const BASE_URL = process.argv[2] || 'http://localhost:8080/api/v1'
const CLIENTS = Number(process.argv[3] || 5)
const OPS_PER_CLIENT = Number(process.argv[4] || 20)

async function post(path, body, token) {
  const start = performance.now()
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const elapsed = performance.now() - start
  if (!res.ok) {
    throw new Error(`${path} failed (${res.status}): ${await res.text()}`)
  }
  return { data: await res.json(), elapsed }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  return sorted[idx]
}

async function main() {
  console.log(`SyncForge Benchmark -> ${BASE_URL} | clients=${CLIENTS} | ops/client=${OPS_PER_CLIENT}`)
  const email = `bench-${crypto.randomUUID()}@syncforge.dev`
  const { data: auth } = await post('/auth/register', {
    name: 'Benchmark Runner',
    email,
    password: 'BenchmarkPassword123!',
  })
  const token = auth.accessToken

  const { data: ws } = await post('/workspaces', { name: 'Benchmark Workspace' }, token)
  const docId = crypto.randomUUID()

  // Seed baseline document
  await post(
    '/sync/push',
    {
      clientId: crypto.randomUUID(),
      workspaceId: ws.id,
      deviceName: 'Seeder',
      operations: [
        {
          operationId: crypto.randomUUID(),
          entityId: docId,
          operationType: 'CREATE',
          baseRevision: 0,
          modifiedFields: { title: 'Bench Doc', description: 'Baseline', content: 'Init' },
          createdAt: new Date().toISOString(),
        },
      ],
    },
    token
  )

  const latencies = []
  const startAll = performance.now()

  await Promise.all(
    Array.from({ length: CLIENTS }, async (_, cIdx) => {
      const clientId = crypto.randomUUID()
      for (let i = 0; i < OPS_PER_CLIENT; i++) {
        const clientDocId = crypto.randomUUID()
        const { elapsed } = await post(
          '/sync/push',
          {
            clientId,
            workspaceId: ws.id,
            deviceName: `Bench-Client-${cIdx}`,
            operations: [
              {
                operationId: crypto.randomUUID(),
                entityId: clientDocId,
                operationType: 'CREATE',
                baseRevision: 0,
                modifiedFields: {
                  title: `Doc ${cIdx}-${i}`,
                  description: 'Benchmark payload',
                  content: `Payload ${i}`,
                },
                createdAt: new Date().toISOString(),
              },
            ],
          },
          token
        )
        latencies.push(elapsed)
      }
    })
  )

  const totalMs = performance.now() - startAll
  latencies.sort((a, b) => a - b)
  const totalOps = CLIENTS * OPS_PER_CLIENT
  const throughput = (totalOps / (totalMs / 1000)).toFixed(2)

  console.log('\n--- Benchmark Results ---')
  console.log(`Total operations: ${totalOps}`)
  console.log(`Total wall time:  ${totalMs.toFixed(1)} ms`)
  console.log(`Throughput:       ${throughput} ops/sec`)
  console.log(`Latency p50:      ${percentile(latencies, 50).toFixed(2)} ms`)
  console.log(`Latency p95:      ${percentile(latencies, 95).toFixed(2)} ms`)
  console.log(`Latency p99:      ${percentile(latencies, 99).toFixed(2)} ms`)
}

main().catch((err) => {
  console.error('Benchmark failed:', err)
  process.exit(1)
})
