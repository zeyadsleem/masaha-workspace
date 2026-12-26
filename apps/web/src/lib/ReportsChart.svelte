<script>import {BarChart} from 'layerchart';
const data=[['السبت',1420],['الأحد',1680],['الاتنين',1210],['التلات',1840],['الأربع',1590],['الخميس',2130],['الجمعة',980]].map(d=>({day:d[0],revenue:d[1]}));
</script>
<BarChart {data} x="day" y="revenue" height={220} props={{bars:{fill:'#e8730c',radius:6}}}/>
