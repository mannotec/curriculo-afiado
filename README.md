# Currículo Afiado

**Carreira** · Um produto [Mannotec](https://github.com/mannotec)

Cole o link da vaga, envie seu currículo e prepare uma versão ajustada àquela vaga — sem inventar experiência.

## Como funciona

1. **Link da vaga primeiro.** A ferramenta tenta ler a vaga pelo link (LinkedIn ou outro) usando um leitor próprio em servidor (só o link sai do aparelho; o currículo, não). Sites como o LinkedIn bloqueiam muitas leituras automáticas; quando bloqueia, ela avisa e você cola a descrição. Ela nunca finge que leu.
2. **Currículo por arquivo ou texto.** Importa PDF, .txt ou .md lendo só no seu aparelho (o arquivo nunca sai dele). PDF digitalizado/foto pode não ter texto para tirar; nesse caso, cole o texto.
3. **Match verificável.** Lista os termos principais da vaga que já estão no currículo (com a linha onde aparecem) e os que faltam. A conta é só a cobertura dessa lista — não é nota de recrutador nem de sistema de triagem. Termo em falta só entra se você confirmar que tem aquilo de verdade e escrever a prova (onde e quando).
4. **Sugestões uma a uma.** Nada de "aceitar todos": cada ajuste mostra antes/depois e só entra se você aceitar. Sugestão só reordena/reescreve o que já existe ou usa o que você confirmou.
5. **Editor + modelos + PDF grátis.** Currículo editável, 3 modelos (simples recomendado para sistemas de triagem, moderno azul, clássico), prévia fiel e PDF pela impressão do navegador, com texto selecionável. Também baixa .txt e .md.
6. **IA opcional.** Com a sua própria chave (fica só no seu aparelho), a IA propõe reescritas em JSON, uma a uma para aceitar/recusar. Modos: "refinar o que já existe" (padrão, só fatos) e "sugerir detalhes para confirmar" (cada detalhe marcado "confirme se é verdade"). Não existe modo que inventa experiência sem marcar. Automático usa Groq; Kilo só se você escolher, com aviso de que pode usar o enviado para treinar modelos.

## Para quem

Quem procura emprego e perde horas a adaptar o CV a cada candidatura.

## Estado

Em construção. Este repositório nasceu de uma lista de 10 ideias de negócio com IA testáveis com custo zero; ainda não há clientes nem receita — quando houver, fica registado aqui com números reais.

Leitor de link: Worker próprio no ar em https://curriculo-afiado-leitor.mannofama.workers.dev (código em `worker/leitor.js`, detalhes e medições em `docs/leitor-de-link.md`). Medido em 29/12/2026: vagas reais em Workable/Lever leram 3 de 3; vagas do LinkedIn (`jobs/view`) leram 0 de 3 — o serviço de leitura usado recusa LinkedIn e a busca direta é bloqueada. Para LinkedIn, o caminho garantido continua a ser colar a descrição da vaga.

## Stack (gratuita para começar)

Página estática + PWA no GitHub Pages, sem bibliotecas de terceiros. IA opcional com chave do próprio usuário (Groq/Gemini/OpenRouter/Kilo), guardada só no aparelho. Chaves de API nunca ficam no repositório: sem chave, a análise local continua grátis e a IA mostra erro claro em vez de dados inventados.

## Contato

nascimentodeoliveirawellison@gmail.com
