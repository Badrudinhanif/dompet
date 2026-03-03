"use client";

import { useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';

export default function Dashboard() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState({ pemasukan: 0, pengeluaran: 0, saldo: 0 });

  useEffect(() => {
    checkUserAndFetchData();
    // 2. PASANG RADAR REAL-TIME
    const channel = supabase
      .channel('schema-db-changes') // Beri nama bebas untuk salurannya
      .on(
        'postgres_changes', 
        { 
          event: '*', // Pantau semua kejadian: INSERT, UPDATE, DELETE
          schema: 'public', 
          table: 'transactions' 
        }, 
        (payload) => {
          console.log('Ada perubahan data dari WhatsApp/Web:', payload);
          // Setiap ada perubahan, suruh mesin menarik data ulang secara otomatis
          checkUserAndFetchData(); 
        }
      )
      .subscribe();

    // 3. BERSIHKAN RADAR SAAT HALAMAN DITUTUP
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const checkUserAndFetchData = async () => {
    try {
      // 1. Validasi Identitas (Cek Token Login)
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        // Jika tidak ada token (belum login), tendang kembali ke halaman depan
        window.location.href = '/';
        return;
      }

      // 2. Tarik Data Transaksi + Relasi Kategori
      const { data, error: fetchError } = await supabase
        .from('transactions')
        .select(`
          id,
          amount,
          transaction_date,
          description,
          entry_source,
          categories ( name, type )
        `)
        .order('transaction_date', { ascending: false });

      if (fetchError) throw fetchError;

      // 3. Kalkulasi Saldo (Logika Mesin Klien)
      let totalMasuk = 0;
      let totalKeluar = 0;

      data.forEach(item => {
        if (item.categories.type === 'IN') {
          totalMasuk += Number(item.amount);
        } else {
          totalKeluar += Number(item.amount);
        }
      });

      setSummary({
        pemasukan: totalMasuk,
        pengeluaran: totalKeluar,
        saldo: totalMasuk - totalKeluar
      });

      setTransactions(data);
    } catch (err) {
      console.error("Kesalahan Sistem:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  if (loading) return <div className="flex h-screen items-center justify-center text-black">Memuat brankas data...</div>;
  if (error) return <div className="p-4 bg-red-100 text-red-700">Akses Ditolak: {error}</div>;

  return (
    <div className="min-h-screen bg-gray-50 p-8 text-black">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800">Rekapitulasi Keuangan</h1>
          <button 
            onClick={handleLogout}
            className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded shadow transition"
          >
            Keluar (Logout)
          </button>
        </div>

        {/* Kartu Ringkasan (The Dashboard Metrics) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
            <h3 className="text-gray-500 text-sm font-semibold mb-1">Total Pemasukan</h3>
            <p className="text-2xl font-bold text-green-600">Rp {summary.pemasukan.toLocaleString('id-ID')}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border-l-4 border-red-500">
            <h3 className="text-gray-500 text-sm font-semibold mb-1">Total Pengeluaran</h3>
            <p className="text-2xl font-bold text-red-600">Rp {summary.pengeluaran.toLocaleString('id-ID')}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border-l-4 border-blue-500">
            <h3 className="text-gray-500 text-sm font-semibold mb-1">Sisa Saldo</h3>
            <p className="text-2xl font-bold text-blue-600">Rp {summary.saldo.toLocaleString('id-ID')}</p>
          </div>
        </div>

        {/* Tabel Transaksi Raw (The Ledger) */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full">
            <thead className="bg-gray-800 text-white">
              <tr>
                <th className="py-3 px-4 text-left">Tanggal</th>
                <th className="py-3 px-4 text-left">Kategori</th>
                <th className="py-3 px-4 text-left">Deskripsi</th>
                <th className="py-3 px-4 text-left">Sumber Input</th>
                <th className="py-3 px-4 text-right">Nominal (Rp)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-4 text-center text-gray-500">Belum ada transaksi yang dicatat.</td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4">{new Date(tx.transaction_date).toLocaleDateString('id-ID')}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${tx.categories.type === 'IN' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {tx.categories.name}
                      </span>
                    </td>
                    <td className="py-3 px-4 capitalize">{tx.description}</td>
                    <td className="py-3 px-4 text-xs text-gray-500">{tx.entry_source}</td>
                    <td className={`py-3 px-4 text-right font-bold ${tx.categories.type === 'IN' ? 'text-green-600' : 'text-red-600'}`}>
                      {tx.categories.type === 'IN' ? '+' : '-'}{Number(tx.amount).toLocaleString('id-ID')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}