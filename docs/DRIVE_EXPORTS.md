# Pastas de exportação do painel

Use a raiz sincronizada que já existe. Crie a pasta e salve o arquivo em um lado da sincronização.
Os exemplos usam uma marca fictícia e uma raiz local.

```powershell
python tools/preparar_export.py --raiz E:\Exports --marca Teste stories 2026-12-23
python tools/preparar_export.py --raiz E:\Exports --marca Teste reel R11111111
python tools/preparar_export.py --raiz E:\Exports --marca Teste post P33333333
```

Os comandos imprimem as pastas `Teste/Stories/2026-12-23/`, `Teste/Reels/R11111111/` e
`Teste/Posts/P33333333/`. Uma pasta já existente com o mesmo código e um título, como
`R11111111 - Titulo`, será reutilizada. Duas pastas com o mesmo código precisam de revisão.
A pasta da marca precisa estar dentro da raiz de exports.

Use o dia da publicação para a pasta de Stories. Numere os arquivos na ordem em que devem sair.
Guarde as imagens de um carrossel na mesma pasta do post e numere os slides.
Na etapa atual, a conferência usa a data do post. A verificação da data efetiva de publicação entra em 6.8.

## Conferência local

O comando abaixo lê os arquivos e gera um relatório JSON de correspondências e pendências. O manifesto
fica em `private/`. Mapeie em `brands` as chaves de marca aos nomes exatos das pastas. Em `posts`, informe
`id`, `brand`, `date` e `platforms`, no formato interno do painel. Os códigos começam com R para Reels
e P para Feed, seguidos dos últimos oito caracteres do ID do post em maiúsculas.

```powershell
tools\php\php.exe tools/conferir_exports.php E:\Exports private\exports-manifest.json
```

O relatório inclui nomes de arquivos. Guarde-o em `private/` se precisar salvar uma cópia.
Um arquivo incompleto, sem correspondência ou com associação ambígua fica pendente.
O leitor do Drive no KingHost e as ações de aprovação no painel serão verificados na integração.
