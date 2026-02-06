/**
 * ゴミ収集ルート管理システム - メインアプリケーション
 */

class GarbageRouteApp {
    constructor() {
        // 初期設定
        this.map = null;
        this.userMarker = null;
        this.garbageMarkers = [];
        this.userLocation = null;
        this.collectionStatus = {}; // IDごとのステータス { id: boolean }

        // デフォルト位置（東京駅周辺）
        this.defaultCenter = [35.6812, 139.7671];
        this.defaultZoom = 15;

        // DOM要素
        this.locateBtn = document.getElementById('locate-btn');
        this.statusEl = document.getElementById('status');
        this.nearestListEl = document.getElementById('nearest-list');

        // ステータス読み込み
        this.loadStatus();

        // 初期化
        this.init();
    }

    /**
     * アプリケーション初期化
     */
    init() {
        this.initMap();
        this.bindEvents();
        this.displayGarbagePoints();
    }

    /**
     * ステータスをlocalStorageからロード
     */
    loadStatus() {
        try {
            const saved = localStorage.getItem('garbageCollectionStatus');
            if (saved) {
                this.collectionStatus = JSON.parse(saved);
            }
        } catch (e) {
            console.error('ステータスの読み込みに失敗しました', e);
        }
    }

    /**
     * ステータスをlocalStorageに保存
     */
    saveStatus() {
        try {
            localStorage.setItem('garbageCollectionStatus', JSON.stringify(this.collectionStatus));
        } catch (e) {
            console.error('ステータスの保存に失敗しました', e);
        }
    }

    /**
     * 回収ステータスを切り替え
     */
    toggleCollectionStatus(id) {
        this.collectionStatus[id] = !this.collectionStatus[id];
        this.saveStatus();

        // UI更新
        this.updateMarkerStyle(id);
        this.updateListItemStyle(id);

        // 最寄りの再計算（リストの表示順序などが変わる可能性がある場合などはここで行うが、今回はスタイル変更のみ）
    }

    /**
     * マーカーのスタイルとポップアップを更新
     */
    updateMarkerStyle(id) {
        const markerObj = this.garbageMarkers.find(m => m.data.id === id);
        if (!markerObj) return;

        const isCollected = !!this.collectionStatus[id];
        const point = markerObj.data;

        // アイコン更新
        markerObj.marker.setIcon(this.createMarkerIcon(isCollected));

        // ポップアップ内容更新
        markerObj.marker.setPopupContent(this.createPopupContent(point, isCollected));
    }

    /**
     * リストアイテムのスタイルを更新
     */
    updateListItemStyle(id) {
        const card = this.nearestListEl.querySelector(`.garbage-card[data-id="${id}"]`);
        if (!card) return;

        const isCollected = !!this.collectionStatus[id];

        if (isCollected) {
            card.classList.add('collected');
        } else {
            card.classList.remove('collected');
        }

        // 必要に応じてボタンの状態なども更新（現在はリストにボタンはないが、必要なら追加）
    }

    /**
     * マーカーアイコンを作成
     */
    createMarkerIcon(isCollected) {
        const color = isCollected ? '#64748b' : '#10b981'; // グレー : 緑
        const className = isCollected ? 'garbage-marker collected' : 'garbage-marker';

        return L.divIcon({
            className: className,
            html: `<div style="background: ${color}; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 3px solid white; box-shadow: 0 2px 10px rgba(0,0,0,0.3); font-size: 16px;">🗑️</div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15]
        });
    }

    /**
     * ポップアップのコンテンツを作成
     */
    createPopupContent(point, isCollected) {
        const statusText = isCollected ? '未回収に戻す' : '回収済みにする';
        const btnClass = isCollected ? 'collected' : '';

        // ポップアップ内のボタンクリックイベントは、HTML文字列として埋め込むため
        // グローバルな関数か、Documentへの委譲が必要。
        // ここでは、ボタンに data属性をつけて、documentのclickイベントで拾う形にするか、
        // または Leafletの Popup open イベントでバインドする方法がある。
        // シンプルに onclick 属性を使うが、thisのスコープ問題があるため、
        // カスタムイベントを発火させる方式にする。

        return `
            <div class="popup-title">${point.name}</div>
            <div class="popup-type">${point.type}</div>
            <div style="margin-top: 8px; font-size: 0.8rem; color: #94a3b8;">${point.address}</div>
            <button class="btn-status ${btnClass}" onclick="window.app.toggleCollectionStatus(${point.id})">
                ${statusText}
            </button>
        `;
    }

    /**
     * マップ初期化
     */
    initMap() {
        // Leafletマップ作成
        this.map = L.map('map').setView(this.defaultCenter, this.defaultZoom);

        // OpenStreetMapタイル追加
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(this.map);
    }

    /**
     * イベントバインド
     */
    bindEvents() {
        this.locateBtn.addEventListener('click', () => this.getCurrentLocation());
    }

    /**
     * ゴミ捨て場マーカーを表示
     */
    displayGarbagePoints() {
        // 各ゴミ捨て場にマーカー追加
        GARBAGE_POINTS.forEach(point => {
            const isCollected = !!this.collectionStatus[point.id];
            const marker = L.marker([point.lat, point.lng], {
                icon: this.createMarkerIcon(isCollected)
            })
                .addTo(this.map)
                .bindPopup(this.createPopupContent(point, isCollected));

            this.garbageMarkers.push({ marker, data: point });
        });
    }

    /**
     * 現在地を取得
     */
    getCurrentLocation() {
        // Geolocation APIの確認
        if (!navigator.geolocation) {
            this.updateStatus('お使いのブラウザは位置情報に対応していません', 'error');
            return;
        }

        this.updateStatus('位置情報を取得中...', 'loading');
        this.locateBtn.disabled = true;

        navigator.geolocation.getCurrentPosition(
            (position) => this.onLocationSuccess(position),
            (error) => this.onLocationError(error),
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    }

    /**
     * 位置情報取得成功時
     */
    onLocationSuccess(position) {
        const { latitude, longitude } = position.coords;
        this.userLocation = { lat: latitude, lng: longitude };

        this.updateStatus(`現在地: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`, 'success');
        this.locateBtn.disabled = false;

        // 現在地マーカー表示
        this.showUserMarker(latitude, longitude);

        // マップを現在地に移動
        this.map.setView([latitude, longitude], 16);

        // 最寄りゴミ捨て場を計算・表示
        this.findNearestGarbagePoints();
    }

    /**
     * 位置情報取得失敗時
     */
    onLocationError(error) {
        let message = '';
        switch (error.code) {
            case error.PERMISSION_DENIED:
                message = '位置情報の使用が許可されていません';
                break;
            case error.POSITION_UNAVAILABLE:
                message = '位置情報を取得できませんでした';
                break;
            case error.TIMEOUT:
                message = '位置情報の取得がタイムアウトしました';
                break;
            default:
                message = '位置情報の取得中にエラーが発生しました';
        }

        this.updateStatus(message, 'error');
        this.locateBtn.disabled = false;
    }

    /**
     * 現在地マーカーを表示
     */
    showUserMarker(lat, lng) {
        // 既存マーカーを削除
        if (this.userMarker) {
            this.map.removeLayer(this.userMarker);
        }

        // ユーザーアイコン作成
        const userIcon = L.divIcon({
            className: 'user-marker',
            html: '<div style="background: #3b82f6; width: 20px; height: 20px; border-radius: 50%; border: 4px solid white; box-shadow: 0 0 15px rgba(59, 130, 246, 0.6);"></div>',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });

        this.userMarker = L.marker([lat, lng], { icon: userIcon })
            .addTo(this.map)
            .bindPopup('<div class="popup-title">📍 現在地</div>')
            .openPopup();
    }

    /**
     * 最寄りのゴミ捨て場を検索
     */
    findNearestGarbagePoints() {
        if (!this.userLocation) return;

        // 各ゴミ捨て場への距離を計算
        const pointsWithDistance = GARBAGE_POINTS.map(point => ({
            ...point,
            distance: this.calculateDistance(
                this.userLocation.lat,
                this.userLocation.lng,
                point.lat,
                point.lng
            )
        }));

        // 距離でソート
        pointsWithDistance.sort((a, b) => a.distance - b.distance);

        // 上位5件を表示
        this.displayNearestList(pointsWithDistance.slice(0, 5));

        // 最寄りのポイントをハイライト
        this.highlightNearest(pointsWithDistance[0]);
    }

    /**
     * Haversine公式で2点間の距離を計算（km）
     */
    calculateDistance(lat1, lng1, lat2, lng2) {
        const R = 6371; // 地球の半径（km）
        const dLat = this.toRad(lat2 - lat1);
        const dLng = this.toRad(lng2 - lng1);

        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);

        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c;
    }

    /**
     * 度をラジアンに変換
     */
    toRad(deg) {
        return deg * (Math.PI / 180);
    }

    /**
     * 最寄りリストを表示
     */
    displayNearestList(points) {
        this.nearestListEl.innerHTML = points.map((point, index) => {
            const isCollected = !!this.collectionStatus[point.id];
            const collectedClass = isCollected ? 'collected' : '';

            return `
            <div class="garbage-card ${index === 0 ? 'nearest' : ''} ${collectedClass}" data-id="${point.id}">
                <div class="garbage-info">
                    <h3>${point.name}</h3>
                    <p>${point.type}</p>
                </div>
                <div class="garbage-card-actions">
                    <div class="garbage-distance">
                        <span class="distance-value">${this.formatDistance(point.distance)}</span>
                        <span class="distance-unit">${point.distance < 1 ? 'm' : 'km'}</span>
                    </div>
                </div>
            </div>
        `}).join('');

        // カードクリックでマップ移動
        this.nearestListEl.querySelectorAll('.garbage-card').forEach(card => {
            card.addEventListener('click', () => {
                const id = parseInt(card.dataset.id);
                const point = GARBAGE_POINTS.find(p => p.id === id);
                if (point) {
                    this.map.setView([point.lat, point.lng], 17);
                    // マーカーのポップアップを開く
                    const markerData = this.garbageMarkers.find(m => m.data.id === id);
                    if (markerData) {
                        markerData.marker.openPopup();
                    }
                }
            });
        });
    }

    /**
     * 距離をフォーマット
     */
    formatDistance(km) {
        if (km < 1) {
            return Math.round(km * 1000);
        }
        return km.toFixed(2);
    }

    /**
     * 最寄りポイントをハイライト
     */
    highlightNearest(point) {
        // 最寄りポイントへのラインを描画
        if (this.nearestLine) {
            this.map.removeLayer(this.nearestLine);
        }

        this.nearestLine = L.polyline([
            [this.userLocation.lat, this.userLocation.lng],
            [point.lat, point.lng]
        ], {
            color: '#10b981',
            weight: 3,
            opacity: 0.7,
            dashArray: '10, 10'
        }).addTo(this.map);

        // 最寄りマーカーのポップアップを開く
        const markerData = this.garbageMarkers.find(m => m.data.id === point.id);
        if (markerData) {
            markerData.marker.openPopup();
        }
    }

    /**
     * ステータス表示を更新
     */
    updateStatus(message, type = '') {
        this.statusEl.textContent = message;
        this.statusEl.className = 'status';
        if (type) {
            this.statusEl.classList.add(type);
        }
    }
}

// アプリケーション起動
document.addEventListener('DOMContentLoaded', () => {
    // グローバル変数にインスタンスを保持して、HTML内のonclickからアクセスできるようにする
    window.app = new GarbageRouteApp();
});
