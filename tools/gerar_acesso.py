"""Gera Token, ICS Token e PIN para um cliente novo do painel.

Uso:  python tools/gerar_acesso.py
Cole os 3 valores na linha do cliente no banco "Clientes" do Notion.
Nada é salvo nem enviado: os valores só aparecem na tela.
"""
import secrets
import string

ALFABETO = string.ascii_letters + string.digits  # sem - ou _ : fácil de copiar, seguro em URL


def token(n=32):
    return "".join(secrets.choice(ALFABETO) for _ in range(n))


def pin():
    fracos = {"1234", "4321", "1212", "2580", "0852", "1122", "6969", "1004", "2000", "2025", "2026", "2027"}
    while True:
        p = f"{secrets.randbelow(10000):04d}"
        if len(set(p)) == 1 or p in fracos:
            continue
        crescente = all(int(p[i + 1]) - int(p[i]) == 1 for i in range(3))
        decrescente = all(int(p[i]) - int(p[i + 1]) == 1 for i in range(3))
        if crescente or decrescente:
            continue
        return p


def codigo():
    """1.13: 6 dígitos para o login pelo endereço único. Sem sequências, repetições ou datas óbvias."""
    while True:
        c = f"{secrets.randbelow(1000000):06d}"
        if len(set(c)) <= 2:  # 111111, 121212, 112211…
            continue
        passos = {int(c[i + 1]) - int(c[i]) for i in range(5)}
        if passos in ({1}, {-1}):  # 123456, 654321
            continue
        if c[:3] == c[3:] or c in {"123123", "102030", "010203", "202020", "000001"}:
            continue
        if c[2:4] in {"19", "20"} and c.startswith(("0", "1", "2", "3")):  # parece data (ddmmaa / dd19aa / dd20aa)
            continue
        return c


if __name__ == "__main__":
    print("Cole no Notion (banco Clientes):\n")
    print(f"  Token     : {token()}")
    print(f"  ICS Token : {token()}")
    print(f"  PIN       : {pin()}")
    print(f"  Código    : {codigo()}   (login pelo endereço único; confira que nenhum outro cliente tem o mesmo)")
    print("\nLink do cliente (depois que o painel estiver no ar):")
    print("  https://brunoedita.com.br/painel/c/<Token>")
    print("Ou o endereço único (1.13): https://brunoedita.com.br/painel  + o Código")
