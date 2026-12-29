'use strict';

const fs = require('fs');
const path = require('path');
const { AccountController } = require('./accountController');

function parseAccountCount(argv) {
  const arg = argv.find((a) => a.startsWith('--accounts='));
  if (!arg) return 2;
  const val = Number(arg.split('=')[1]);
  if (!Number.isInteger(val) || val < 1 || val > 6) return 2;
  return val;
}

async function main() {
  const baseDir = process.cwd();
  const count = parseAccountCount(process.argv.slice(2));

  fs.mkdirSync(path.join(baseDir, 'profiles'), { recursive: true });
  fs.mkdirSync(path.join(baseDir, 'logs'), { recursive: true });

  console.log('==============================================');
  console.log(` Poke Sigma Auto-Hunt — Abrindo ${count} conta(s)`);
  console.log('==============================================');
  console.log('Cada janela usa um perfil isolado e salva o login.');
  console.log('Pressione Ctrl+C neste terminal para encerrar tudo.\n');

  const closedIds = new Set();
  const controllers = [];

  const handleAllClosed = (id) => {
    closedIds.add(id);
    if (closedIds.size >= controllers.length) {
      console.log('\nTodas as janelas foram fechadas. Encerrando...');
      process.exit(0);
    }
  };

  for (let i = 1; i <= count; i++) {
    controllers.push(new AccountController(i, { baseDir, onAllClosed: handleAllClosed }));
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('\nEncerrando navegadores...');
    await Promise.all(controllers.map((c) => c.close()));
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  const results = await Promise.allSettled(controllers.map((c) => c.start()));
  results.forEach((res, idx) => {
    if (res.status === 'rejected') {
      console.error(`[Conta ${idx + 1}] Falha ao iniciar:`, res.reason?.message || res.reason);
      closedIds.add(idx + 1);
    }
  });

  if (closedIds.size >= controllers.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
