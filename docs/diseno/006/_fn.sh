cobro_desk () 
{ 
    local estado=$1;
    cat <<EOF
<div class="app">$(cat _riel.html)<main class="main">
<div style="display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:16px;align-items:start">
<div>
<div class="ruta"><a>Caja</a> › <a>Laura Méndez Ruiz</a> › Cobro</div>
<h1>Cobro</h1><div class="sec" style="margin-bottom:12px">Un ticket es de un solo titular. Ya trae sus 2 TAGs que deben, con los meses propuestos.</div>
<div class="grid">
<div class="card p3"><div class="row between"><span class="mono">10000123</span><span class="row"><span class="b2">Nissan Versa · RTX-123</span><span class="est mor">MOROSO</span>›<span class="est ok">OK</span></span><span class="mono">\$1,350.00</span></div>
<div class="row" style="margin-top:8px"><span class="b2 muted">Meses</span><span class="tg"><span>1</span><span>2</span><span class="on">3</span><span>6</span><span>12</span></span><span class="b2 muted">ene – mar 2027</span></div>
<div class="row" style="margin-top:4px"><span class="btn sm">Reponer</span><span class="btn sm">Quitar</span></div></div>
<div class="card p3"><div class="row between"><span class="mono">10000456</span><span class="row"><span class="b2">Mazda 3 · PLK-908</span><span class="est ok">OK</span>›<span class="est ok">OK</span></span><span class="mono">\$4,860.00</span></div>
<div class="row" style="margin-top:8px"><span class="b2 muted">Meses</span><span class="tg"><span>1</span><span>2</span><span>3</span><span>6</span><span class="on">Anualidad</span></span><span class="b2 muted">feb 2027 – ene 2028</span></div>
<div class="row" style="margin-top:4px"><span class="btn sm">Reponer</span><span class="btn sm">Quitar</span></div></div>
</div>
<div class="card p3 grid" style="margin-top:12px;gap:12px">
<div class="row"><span class="b2 muted">Extras</span><span class="btn out">Agregar TAG nuevo</span><span class="row"><span class="chk"></span> Porta tag suelto \$80.00</span></div>
EOF

    if [ "$estado" = sin ];    then
        cat <<'EOF'
<div class="row" role="group" aria-label="Descuento"><span class="b2 muted" style="width:72px">Descuento</span><span class="btn out" id="ab">Agregar descuento <kbd>Alt S</kbd></span></div>
EOF

    else
        cat <<'EOF'
<div class="row" role="group" aria-label="Descuento"><span class="b2 muted" style="width:72px">Descuento</span><span class="mono fw">−$400.00</span><span class="b2">por TAG: 10000123, 10000456</span><span class="btn out">Editar descuento <kbd>Alt S</kbd></span></div>
EOF

    fi
    cat <<'EOF'
<div style="display:grid;grid-template-columns:180px 1fr;gap:12px"><div><span class="lbl">Ajuste (solo positivo)</span><div class="inp r mono"></div></div><div><span class="lbl">Motivo del ajuste</span><div class="inp muted">Obligatorio si hay ajuste</div></div></div>
<div class="row"><span class="b2 muted">Método (Alt M)</span><span class="tg"><span class="on">Efectivo</span><span>Tarjeta</span><span>Transferencia</span></span></div>
</div>
<div class="b2 muted" style="margin-top:8px">Alt A anualidad para todos los TAGs.</div>
</div>
<section class="card" style="padding:0;overflow:hidden"><div class="guil"></div><div style="padding:16px">
<div class="b2 muted" style="margin-bottom:8px">Vista previa del cobro</div>
EOF

    if [ "$estado" = error ];    then
        echo '<div class="e" role="alert" style="margin-bottom:8px">El descuento ya pasa del máximo ($1,200.00) con los cambios del cobro. Edita o quita el descuento.</div>';
    fi;
    cat <<'EOF'
<div style="margin-bottom:8px"><div class="linea"><span>10000123 · Mensualidad, 3 meses</span><span class="mono">$1,350.00</span></div><div class="b2 muted">Pagado hasta mar 2027 · OK</div></div>
<div style="margin-bottom:8px"><div class="linea"><span>10000456 · Anualidad</span><span class="mono">$4,860.00</span></div><div class="b2 muted">Pagado hasta ene 2028 · OK</div></div>
EOF

    if [ "$estado" != sin ];    then
        cat <<'EOF'
<div class="hr" style="padding-top:8px;margin-top:8px">
<div class="linea"><span>Descuento por TAG (2)</span><span class="mono">−$400.00</span></div>
<div class="b2 muted">Al confirmar se envía a revisión.</div>
<div class="row" style="gap:4px;margin-left:-8px"><span class="btn sm">Editar</span><span class="btn sm" aria-label="Quitar el descuento">Quitar</span></div>
</div>
EOF

    fi
    if [ "$estado" = sin ]; then
        T='$6,210.00';
    else
        T='$5,810.00';
    fi;
    cat <<EOF
<div class="linea hr" style="align-items:baseline;padding-top:8px;margin-top:8px"><span>Total</span><span class="cifra">$T</span></div>
<div class="b2 muted" style="margin:4px 0 12px">Efectivo · sin factura</div>
<span class="btn con full" style="height:40px" $( [ "$estado" = error ] && echo disabled )>Confirmar <kbd>Enter</kbd></span>
<span class="btn full" style="margin-top:4px">Cancelar <kbd>Esc</kbd></span>
</div></section>
</div></main></div>
EOF

}
