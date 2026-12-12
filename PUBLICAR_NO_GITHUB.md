# Atualizar o Buscador RR no GitHub

Este pacote reúne as alterações feitas sobre o ZIP que você enviou. Ele inclui a aba Legislação SEFAZ-RR, o robô de PDFs, a rotina diária do GitHub Actions e a correção das notícias na execução local. No Vercel, o app continua usando a função api/rt-noticias.js que já existe no repositório.

1. Extraia o ZIP em uma pasta separada.
2. Na sua cópia do repositório, copie os arquivos do ZIP para a raiz, preservando as pastas tools, data e .github. No Windows, habilite a exibição de itens ocultos se precisar localizar .github. Se publicar pelo navegador, use Add file → Upload files e confira as pastas antes de confirmar.
3. Se já existir data/sefaz-rr/catalogo.json no repositório, mantenha a versão que já foi alimentada pelo robô. Inclua o catálogo inicial do ZIP somente na primeira instalação. Preserve também eventuais alterações recentes que você fez nos arquivos existentes.
4. Faça o commit no branch ligado ao seu projeto no Vercel e aguarde o deploy. Não é preciso reinstalar o atalho do site.
5. No GitHub, abra Actions → Atualizar PDFs da SEFAZ-RR → Run workflow. A rotina grava o catálogo e os PDFs no repositório. Verifique se a execução tem permissão de gravação no branch.
6. Após a publicação, confira as abas Legislação SEFAZ-RR e Reforma Tributária → Notícias ao vivo. Se o app mostrar Nova versão disponível, clique em Atualizar.

O pacote não inclui credenciais, dados do Supabase nem PDFs baixados no seu computador. Inclua os arquivos na raiz do repositório existente, pois este ZIP contém somente as atualizações.
