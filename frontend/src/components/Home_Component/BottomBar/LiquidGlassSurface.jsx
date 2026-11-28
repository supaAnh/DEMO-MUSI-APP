const LiquidGlassSurface = ({ children, className = "", style, playerTheme }) => {
    return (
        <div className={className} style={style} data-player-theme={playerTheme}>
            <div
                className="glass-container"
                data-glass-rendering="css"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "hidden", borderRadius: "inherit", pointerEvents: "none", zIndex: 0 }}
            >
                <div className="liquid-glass-player-content" style={{ pointerEvents: "auto" }}>{children}</div>
            </div>
        </div>
    );
};

export default LiquidGlassSurface;
